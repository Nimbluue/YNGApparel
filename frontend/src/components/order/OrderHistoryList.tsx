import {
  CANCEL_REQUEST_STATUS,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  type OrderSummaryDto,
  type ProductionStatus,
} from '@yng/shared';
import { motion } from 'framer-motion';
import { ArrowRight, Search, Shirt, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { formatRupiah } from '../../utils/formatRupiah';
import {
  formatLocalizedWibDateTime,
  getLocalizedFulfillmentLabel,
  getLocalizedPaymentSchemeLabel,
} from '../../utils/localizedLabels';
import { TAB_SPRING } from '../../utils/motion';
import { Badge, PaymentBadge, ProductionBadge } from '../ui/Badge';
import { EditorialButton } from '../ui/EditorialButton';
import { EmptyState } from '../ui/EmptyState';
import { IconTooltip } from '../ui/IconTooltip';

type OrderFilterTab = 'all' | 'awaiting_payment' | 'production' | 'completed' | 'cancelled';

export interface OrderHistoryListProps {
  orders: OrderSummaryDto[];
  emptyAction?: ReactNode;
  layoutIdSuffix?: string;
}

function getOrderFilterCategory(order: OrderSummaryDto): Exclude<OrderFilterTab, 'all'> {
  if (order.productionStatus === PRODUCTION_STATUS.CANCELLED) {
    return 'cancelled';
  }
  if (order.productionStatus === PRODUCTION_STATUS.COMPLETED) {
    return 'completed';
  }
  const needsInitialProof =
    order.productionStatus === PRODUCTION_STATUS.NEW_ORDER &&
    order.initialPaymentStatus === PAYMENT_STATUS.PENDING &&
    !order.initialPaymentHasProof;
  const awaitingBalance = order.productionStatus === PRODUCTION_STATUS.AWAITING_SETTLEMENT;
  if (needsInitialProof || awaitingBalance) {
    return 'awaiting_payment';
  }
  return 'production';
}

function getMiniProgressStageIndex(status: ProductionStatus): number {
  switch (status) {
    case PRODUCTION_STATUS.NEW_ORDER:
      return 1;
    case PRODUCTION_STATUS.PRINT_QUEUE:
      return 2;
    case PRODUCTION_STATUS.PRESSING_QC:
      return 3;
    case PRODUCTION_STATUS.AWAITING_SETTLEMENT:
    case PRODUCTION_STATUS.SHIPPING:
      return 4;
    case PRODUCTION_STATUS.COMPLETED:
      return 5;
    case PRODUCTION_STATUS.CANCELLED:
    default:
      return 0;
  }
}

/**
 * Daftar riwayat pesanan Visual-First (thumbnail 80x80, tab filter status dengan indikator
 * Crimson meluncur, kotak cari cepat, dan progress bar 5 segmen).
 */
export function OrderHistoryList({
  orders,
  emptyAction,
  layoutIdSuffix = 'orders',
}: OrderHistoryListProps) {
  const { locale, t, pick } = useLanguage();
  const [activeTab, setActiveTab] = useState<OrderFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const counts = useMemo(() => {
    const map: Record<OrderFilterTab, number> = {
      all: orders.length,
      awaiting_payment: 0,
      production: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const order of orders) {
      const cat = getOrderFilterCategory(order);
      map[cat] += 1;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (activeTab !== 'all' && getOrderFilterCategory(order) !== activeTab) {
        return false;
      }
      if (!q) return true;
      const haystack = `${order.orderCode} ${order.primaryItemName ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [activeTab, orders, searchQuery]);

  if (orders.length === 0) {
    return (
      <EmptyState
        title={t('account.ordersEmptyTitle')}
        description={t('account.ordersEmptyBody')}
        action={emptyAction}
      />
    );
  }

  const filterTabs: Array<{ key: OrderFilterTab; label: string; count: number }> = [
    { key: 'all', label: t('orders.tabAll'), count: counts.all },
    {
      key: 'awaiting_payment',
      label: t('orders.tabAwaitingPayment'),
      count: counts.awaiting_payment,
    },
    { key: 'production', label: t('orders.tabProduction'), count: counts.production },
    { key: 'completed', label: t('orders.tabCompleted'), count: counts.completed },
    { key: 'cancelled', label: t('orders.tabCancelled'), count: counts.cancelled },
  ];

  return (
    <div className="space-y-4">
      {/* Bar Filter Status & Pencarian */}
      <div className="flex flex-col gap-3 border-b border-line pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label={pick('Filter status pesanan', 'Order status filters')}
          className="flex items-center gap-1 overflow-x-auto pb-1 [scrollbar-width:none]"
        >
          {filterTabs.map((tab) => {
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.key)}
                className={`relative inline-flex min-h-[40px] shrink-0 items-center gap-1.5 px-3 py-2 font-sans text-xs font-semibold transition-colors duration-[180ms] ${
                  isSelected ? 'text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                  ({tab.count})
                </span>
                {isSelected ? (
                  <motion.span
                    layoutId={`order-filter-tab-${layoutIdSuffix}`}
                    transition={TAB_SPRING}
                    className="pointer-events-none absolute bottom-0 left-2 right-2 h-[2px] bg-crimson"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-64">
          <label htmlFor={`order-search-${layoutIdSuffix}`} className="sr-only">
            {t('orders.searchPlaceholder')}
          </label>
          <Search
            size={15}
            strokeWidth={1.5}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            id={`order-search-${layoutIdSuffix}`}
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t('orders.searchPlaceholder')}
            className="min-h-[38px] w-full rounded-sm border border-line bg-surface py-1.5 pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none"
          />
          {searchQuery ? (
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
              <IconTooltip
                label={pick('Bersihkan pencarian', 'Clear search')}
                compact
                tooltipAlign="right"
                onClick={() => setSearchQuery('')}
                className="h-7 w-7 text-ink-muted hover:bg-parchment hover:text-ink"
              >
                <X size={13} strokeWidth={1.75} aria-hidden="true" />
              </IconTooltip>
            </div>
          ) : null}
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-sm border border-line bg-surface px-5 py-10 text-center">
          <p className="text-sm font-medium text-ink">{t('orders.noFilterMatch')}</p>
          <button
            type="button"
            onClick={() => {
              setActiveTab('all');
              setSearchQuery('');
            }}
            className="mt-3 text-xs font-semibold text-crimson underline-offset-4 hover:underline"
          >
            {t('catalog.resetFilters')}
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredOrders.map((order) => {
            const isCancelled = order.productionStatus === PRODUCTION_STATUS.CANCELLED;
            const stageIndex = getMiniProgressStageIndex(order.productionStatus);
            const needsInitialUpload =
              order.productionStatus === PRODUCTION_STATUS.NEW_ORDER &&
              order.initialPaymentStatus === PAYMENT_STATUS.PENDING &&
              !order.initialPaymentHasProof;
            const needsSettlementUpload =
              order.productionStatus === PRODUCTION_STATUS.AWAITING_SETTLEMENT;
            const needsPaymentAction = needsInitialUpload || needsSettlementUpload;
            const showPaymentBadgeInsteadOfProduction =
              Boolean(order.initialPaymentStatus) &&
              order.cancelRequestStatus !== CANCEL_REQUEST_STATUS.PENDING &&
              order.productionStatus === PRODUCTION_STATUS.NEW_ORDER;
            const primaryLabel = order.primaryItemName ?? order.orderCode;
            const showRemainingHint =
              order.remainingBalance > 0 && order.remainingBalance < order.grandTotal;

            return (
              <article
                key={order.transactionUuid}
                className="rounded-sm border border-line bg-surface p-4 transition-colors duration-[180ms] hover:border-line-strong sm:p-5"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  {/* Kiri + Tengah: Visual Thumbnail 80x80 & Identitas */}
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    {/* Thumbnail Persegi Penuh 80x80 */}
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-sm border border-line bg-stone">
                      {order.primaryItemImageUrl ? (
                        <img
                          src={order.primaryItemImageUrl}
                          alt={primaryLabel}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover object-center"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-ink-muted">
                          <Shirt size={24} strokeWidth={1.4} aria-hidden="true" />
                        </div>
                      )}

                      {order.itemCount > 1 ? (
                        <span
                          aria-label={t('orders.moreItems', { count: order.itemCount - 1 })}
                          className="absolute bottom-1 right-1 rounded-sm bg-obsidian/90 px-1.5 py-0.5 font-sans text-[10px] font-semibold leading-none text-white tabular-nums"
                        >
                          +{order.itemCount - 1}
                        </span>
                      ) : null}
                    </div>

                    {/* Tengah: Identitas Order + Mini Progress Bar 5 Tahap */}
                    <div className="min-w-0 flex-1 space-y-2">
                      {/* Baris 1: Kode Order + Maks. 2 Badge Status Semantik */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="order-code text-sm font-bold text-ink">
                          {order.orderCode}
                        </span>
                        <ProductionBadge
                          status={order.productionStatus}
                          fulfillmentType={order.fulfillmentType}
                          locale={locale}
                        />
                        {order.cancelRequestStatus === CANCEL_REQUEST_STATUS.PENDING ? (
                          <Badge variant="warn" dot>
                            {t('cancel.badgePending')}
                          </Badge>
                        ) : showPaymentBadgeInsteadOfProduction && order.initialPaymentStatus ? (
                          <PaymentBadge
                            status={order.initialPaymentStatus}
                            proofImagePath={order.initialPaymentHasProof ? 'uploaded' : null}
                            locale={locale}
                          />
                        ) : null}
                      </div>

                      {/* Baris 2: Nama Model Utama Â· Qty Â· Pengiriman & Waktu Buat */}
                      <div>
                        <p className="truncate font-sans text-sm font-medium text-ink">
                          {primaryLabel} <span className="text-ink-muted">Â·</span>{' '}
                          <span className="font-sans text-xs tabular-nums">
                            {order.totalQty} pcs
                          </span>{' '}
                          <span className="text-ink-muted">Â·</span>{' '}
                          <span className="text-xs text-ink-muted">
                            {getLocalizedFulfillmentLabel(order.fulfillmentType, locale)}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                          {formatLocalizedWibDateTime(order.createdAt, locale)} Â·{' '}
                          {getLocalizedPaymentSchemeLabel(
                            order.paymentScheme,
                            order.dpPercentSnapshot,
                            locale
                          )}
                        </p>
                      </div>

                      {/* Baris 3: Mini Progress Bar 5 Segmen */}
                      {isCancelled ? (
                        <div className="flex items-center gap-2 pt-0.5">
                          <span className="h-1.5 w-8 rounded-sm bg-crimson/70" aria-hidden="true" />
                          <span className="font-sans text-[11px] font-semibold text-crimson">
                            {t('orders.cancelledLabel')}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5 pt-0.5">
                          <div
                            aria-hidden="true"
                            className="grid h-1.5 w-full max-w-[220px] grid-cols-5 gap-1"
                          >
                            {Array.from({ length: 5 }).map((_, segIdx) => {
                              const stepNum = segIdx + 1;
                              const isCompleted = stageIndex === 5 ? true : stepNum < stageIndex;
                              const isCurrent = stageIndex < 5 && stepNum === stageIndex;
                              return (
                                <span
                                  key={stepNum}
                                  className={`h-full rounded-sm ${
                                    isCurrent ? 'bg-crimson' : isCompleted ? 'bg-ink' : 'bg-stone'
                                  }`}
                                />
                              );
                            })}
                          </div>
                          <span className="shrink-0 font-sans text-[11px] text-ink-muted tabular-nums">
                            {t('orders.progressStage', { current: stageIndex })}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Kanan: Nominal Tagihan & CTA Kontekstual */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 md:flex-col md:items-end md:border-t-0 md:pt-0">
                    <div className="text-left md:text-right">
                      <p className="text-[11px] font-medium text-ink-muted">
                        {t('orders.totalLabel')}
                      </p>
                      <p className="font-sans text-base font-bold text-ink tabular-nums sm:text-lg">
                        {formatRupiah(order.grandTotal)}
                      </p>
                      {showRemainingHint ? (
                        <p className="font-sans text-[11px] text-ink-muted tabular-nums">
                          {t('orders.remainingShort', {
                            amount: formatRupiah(order.remainingBalance),
                          })}
                        </p>
                      ) : null}
                    </div>

                    <EditorialButton
                      to={`/pesanan/${order.transactionUuid}`}
                      variant={needsPaymentAction ? 'crimson' : 'secondary'}
                      size="sm"
                      className="group w-full sm:w-auto"
                    >
                      <span>
                        {needsPaymentAction ? t('orders.payUploadBtn') : t('orders.viewDetailBtn')}
                      </span>
                      {!needsPaymentAction ? (
                        <ArrowRight
                          size={13}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className="transition-transform duration-[180ms] group-hover:translate-x-[3px]"
                        />
                      ) : null}
                    </EditorialButton>
                  </div>
                </div>

                {needsInitialUpload && order.paymentDueAt ? (
                  <p className="mt-3 rounded-sm border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-status-warn">
                    {pick(
                      'Menunggu bukti pembayaran awal sebelum',
                      'Awaiting initial payment proof before'
                    )}{' '}
                    <span className="font-sans font-semibold tabular-nums">
                      {formatLocalizedWibDateTime(order.paymentDueAt, locale)}
                    </span>
                    .
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
