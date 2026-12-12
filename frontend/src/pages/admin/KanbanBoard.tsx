import {
  CANCEL_REQUEST_STATUS,
  DESIGN_STATUS,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  getFulfillmentLabel,
  getProductionStatusLabel,
  type AdminOrderCardDto,
  type ProductionStatus,
} from '@yng/shared';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowUpRight, Plus } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AdminRefreshButton } from '../../components/admin/AdminRefreshButton';
import { ScrollReveal } from '../../components/motion/MotionPrimitives';
import { Badge, DesignBadge, PaymentBadge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input } from '../../components/ui/Input';
import { LiveSyncIndicator } from '../../components/ui/LiveSyncIndicator';
import { Spinner } from '../../components/ui/Spinner';
import { adminOrderQueryKeys, getAdminKanbanBoard } from '../../services/adminOrderService';
import { formatWibDate } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';
import { formatRupiah } from '../../utils/formatRupiah';
import { STUDIO_EASE } from '../../utils/motion';
import { ORDER_POLL_INTERVAL_MS } from '../../utils/smartPolling';

const CARD_MOTION = { duration: 0.18, ease: STUDIO_EASE };

type KanbanUrgency = 'crimson' | 'amber' | 'emerald' | 'cobalt';

const URGENCY_BORDER_CLASS: Readonly<Record<KanbanUrgency, string>> = {
  crimson: 'border-l-[#DC2626]',
  amber: 'border-l-[#D97706]',
  emerald: 'border-l-[#059669]',
  cobalt: 'border-l-[#2563EB]',
};

function orderNeedsAttention(order: AdminOrderCardDto): boolean {
  return (
    order.hasPendingProof ||
    order.designStatus === DESIGN_STATUS.NEED_REVISION ||
    order.addressIncomplete ||
    order.readyToProcess ||
    order.cancelRequestStatus === CANCEL_REQUEST_STATUS.PENDING
  );
}

function isOrderOverdue(order: AdminOrderCardDto): boolean {
  if (!order.paymentDueAt || order.remainingBalance <= 0) return false;
  const dueTime = new Date(order.paymentDueAt).getTime();
  return Number.isFinite(dueTime) && Date.now() > dueTime;
}

function getCardUrgency(order: AdminOrderCardDto): KanbanUrgency {
  if (isOrderOverdue(order)) {
    return 'crimson';
  }
  const awaitingProof =
    order.initialPaymentStatus === PAYMENT_STATUS.PENDING && !order.initialPaymentHasProof;
  if (
    order.cancelRequestStatus === CANCEL_REQUEST_STATUS.PENDING ||
    order.hasPendingProof ||
    awaitingProof ||
    order.designStatus === DESIGN_STATUS.NEED_REVISION ||
    order.addressIncomplete
  ) {
    return 'amber';
  }
  if (
    order.remainingBalance <= 0 &&
    (order.productionStatus === PRODUCTION_STATUS.PRESSING_QC ||
      order.productionStatus === PRODUCTION_STATUS.SHIPPING ||
      order.productionStatus === PRODUCTION_STATUS.COMPLETED)
  ) {
    return 'emerald';
  }
  return 'cobalt';
}

interface KanbanOrderCardProps {
  order: AdminOrderCardDto;
}

function KanbanOrderCard({ order }: KanbanOrderCardProps) {
  const urgency = getCardUrgency(order);
  const borderAccentClass = URGENCY_BORDER_CLASS[urgency];
  const overdue = isOrderOverdue(order);

  // Maksimal 2 badge padat berprioritas tertinggi agar kartu tidak bising
  const cardBadges: ReactNode[] = [];

  if (order.cancelRequestStatus === CANCEL_REQUEST_STATUS.PENDING) {
    cardBadges.push(
      <Badge key="cancel" variant="warn" dot>
        Pengajuan Batal
      </Badge>
    );
  } else if (overdue) {
    cardBadges.push(
      <Badge key="overdue" variant="err" dot>
        Lewat Tenggat
      </Badge>
    );
  } else if (order.hasPendingProof) {
    cardBadges.push(
      <Badge key="proof" variant="warn" dot>
        Bukti Baru
      </Badge>
    );
  } else if (order.addressIncomplete) {
    cardBadges.push(
      <Badge key="address" variant="err" dot>
        Alamat Kurang
      </Badge>
    );
  } else if (order.readyToProcess) {
    cardBadges.push(
      <Badge key="ready" variant="info" dot>
        Siap Cetak
      </Badge>
    );
  } else if (order.initialPaymentStatus) {
    cardBadges.push(
      <PaymentBadge
        key="pay"
        status={order.initialPaymentStatus}
        proofImagePath={order.initialPaymentHasProof ? 'has-proof' : null}
      />
    );
  }

  if (cardBadges.length < 2) {
    if (order.designStatus === DESIGN_STATUS.NEED_REVISION) {
      cardBadges.push(<DesignBadge key="design" status={order.designStatus} />);
    } else if (order.hasCustomColor) {
      cardBadges.push(
        <Badge key="color" variant="neutral">
          Warna Custom
        </Badge>
      );
    } else if (
      order.designStatus === DESIGN_STATUS.PENDING &&
      !order.readyToProcess &&
      !order.hasPendingProof
    ) {
      cardBadges.push(<DesignBadge key="design" status={order.designStatus} />);
    }
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={CARD_MOTION}
      className="w-full min-w-0"
    >
      <Link
        to={`/admin/orders/${order.transactionUuid}`}
        className={`group block w-full rounded-[2px] border border-line border-l-[3px] ${borderAccentClass} bg-surface p-3.5 transition-colors duration-150 hover:border-ink/35 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="order-code text-sm font-semibold text-ink transition-colors group-hover:text-crimson">
            #{order.orderCode}
          </span>
          <span className="shrink-0 font-sans text-[11px] text-ink-muted tabular-nums">
            {formatWibDate(order.createdAt)}
          </span>
        </div>

        <div className="mt-2 space-y-0.5">
          <p className="truncate font-sans text-sm font-semibold text-ink">{order.customerName}</p>
          <p className="truncate font-sans text-xs text-ink-muted tabular-nums">
            {order.totalQty} pcs · {getFulfillmentLabel(order.fulfillmentType)}
            {order.qcPhotoCount > 0 ? ` · QC ${order.qcPhotoCount}` : ''}
          </p>
        </div>

        {cardBadges.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">{cardBadges.slice(0, 2)}</div>
        ) : null}

        <div className="mt-3 flex items-end justify-between gap-2 border-t border-line pt-2.5">
          <div className="min-w-0">
            <p className="font-sans text-sm font-semibold text-ink tabular-nums">
              {formatRupiah(order.grandTotal)}
            </p>
            {order.remainingBalance > 0 ? (
              <p className="font-sans text-[11px] font-medium text-[#B45309] tabular-nums">
                Sisa {formatRupiah(order.remainingBalance)}
              </p>
            ) : (
              <p className="font-sans text-[11px] font-medium text-[#059669]">Lunas</p>
            )}
          </div>

          <ArrowUpRight
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className="shrink-0 text-ink-muted opacity-40 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-crimson group-hover:opacity-100"
          />
        </div>
      </Link>
    </motion.article>
  );
}

export default function KanbanBoard() {
  const [searchTerm, setSearchTerm] = useState('');
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [mobileStatus, setMobileStatus] = useState<ProductionStatus | null>(null);

  const kanbanQuery = useQuery({
    queryKey: adminOrderQueryKeys.kanban,
    queryFn: getAdminKanbanBoard,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: ORDER_POLL_INTERVAL_MS,
  });

  const filteredColumns = useMemo(() => {
    const columns = kanbanQuery.data?.columns ?? [];
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return columns.map((col) => {
      const orders = col.orders.filter((order) => {
        if (attentionOnly && !orderNeedsAttention(order)) return false;
        if (!normalizedSearch) return true;
        return (
          order.orderCode.toLowerCase().includes(normalizedSearch) ||
          order.customerName.toLowerCase().includes(normalizedSearch) ||
          order.customerWhatsapp.toLowerCase().includes(normalizedSearch)
        );
      });
      return {
        ...col,
        orders,
        filteredCount: orders.length,
      };
    });
  }, [kanbanQuery.data, searchTerm, attentionOnly]);

  const totalActiveOrders = useMemo(
    () => (kanbanQuery.data?.columns ?? []).reduce((sum, col) => sum + col.count, 0),
    [kanbanQuery.data]
  );

  const attentionCount = useMemo(
    () =>
      (kanbanQuery.data?.columns ?? []).reduce(
        (sum, col) => sum + col.orders.filter(orderNeedsAttention).length,
        0
      ),
    [kanbanQuery.data]
  );

  const activeMobileColumn = useMemo(() => {
    if (filteredColumns.length === 0) return null;
    if (mobileStatus) {
      const matched = filteredColumns.find((col) => col.status === mobileStatus);
      if (matched) return matched;
    }
    return filteredColumns[0] ?? null;
  }, [filteredColumns, mobileStatus]);

  return (
    <div className="w-full min-w-0 space-y-4 lg:space-y-6">
      {/* Mobile Header + Compact KPI Strip (< lg) — kartu pesanan langsung terlihat above the fold */}
      <section className="space-y-3 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              RUANG PRODUKSI — YNG APPAREL
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <AdminRefreshButton
              label="Muat Ulang Dashboard"
              isFetching={kanbanQuery.isFetching}
              onClick={() => void kanbanQuery.refetch()}
            />
            <Link
              to="/admin/orders/new"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-[2px] bg-crimson px-3 font-display text-xs font-semibold uppercase tracking-[0.06em] text-white transition-colors active:bg-crimson-hover"
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
              <span>Order</span>
            </Link>
          </div>
        </div>

        {kanbanQuery.data ? (
          <div className="grid grid-cols-3 divide-x divide-black/10 rounded-lg border border-black/10 bg-white py-2 text-center">
            <div className="px-2">
              <p className="font-sans text-[10px] font-medium uppercase tracking-[0.04em] text-ink-muted">
                Aktif
              </p>
              <p className="mt-0.5 font-display text-lg font-bold leading-tight text-ink tabular-nums">
                {totalActiveOrders}
              </p>
            </div>
            <div className="px-2">
              <p className="font-sans text-[10px] font-medium uppercase tracking-[0.04em] text-ink-muted">
                Selesai
              </p>
              <p className="mt-0.5 font-display text-lg font-bold leading-tight text-[#047857] tabular-nums">
                {kanbanQuery.data.archivedCounts.completed}
              </p>
            </div>
            <div className="px-2">
              <p className="font-sans text-[10px] font-medium uppercase tracking-[0.04em] text-ink-muted">
                Batal
              </p>
              <p className="mt-0.5 font-display text-lg font-bold leading-tight text-[#B91C1C] tabular-nums">
                {kanbanQuery.data.archivedCounts.cancelled}
              </p>
            </div>
          </div>
        ) : null}

        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <input
              type="search"
              aria-label="Cari pesanan di dashboard"
              placeholder="Cari kode / nama / WA..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="input-sharp"
            />
          </div>
          <button
            type="button"
            aria-pressed={attentionOnly}
            onClick={() => setAttentionOnly((prev) => !prev)}
            className={`inline-flex min-h-touch shrink-0 items-center gap-1.5 rounded-[2px] border px-3 text-xs font-semibold transition-colors ${
              attentionOnly
                ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                : 'border-black/10 bg-white text-ink'
            }`}
          >
            <AlertCircle
              size={14}
              strokeWidth={1.6}
              aria-hidden="true"
              className={attentionOnly ? 'text-[#B45309]' : 'text-ink-muted'}
            />
            <span className="tabular-nums">{attentionCount}</span>
          </button>
        </div>
      </section>

      {/* Desktop Header (>= lg) — Utuh tanpa perubahan */}
      <section className="hidden border-b border-line pb-6 lg:block">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="eyebrow">Ruang Produksi · Alur Pesanan</p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
              Dashboard
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              Pantau antrean produksi aktif di setiap tahap.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LiveSyncIndicator active isFetching={kanbanQuery.isFetching} />
            <motion.div whileTap={{ scale: 0.985 }}>
              <Link
                to="/admin/orders/new"
                className="btn-crimson inline-flex items-center gap-1.5 px-4"
              >
                <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>Order Manual</span>
              </Link>
            </motion.div>

            <AdminRefreshButton
              label="Muat Ulang Dashboard"
              isFetching={kanbanQuery.isFetching}
              onClick={() => void kanbanQuery.refetch()}
            />
          </div>
        </div>

        {kanbanQuery.data ? (
          <div className="mt-6 grid w-full grid-cols-3 divide-x divide-line border-t border-line pt-5">
            <div className="pr-4">
              <div className="mb-1.5 flex items-center gap-2">
                <span aria-hidden="true" className="h-[2px] w-4 bg-crimson" />
                <p className="text-xs font-medium text-muted">Aktif Produksi</p>
              </div>
              <p className="font-display text-2xl font-bold text-ink tabular-nums sm:text-3xl">
                {totalActiveOrders}
              </p>
            </div>
            <div className="px-4">
              <p className="text-xs font-medium text-muted">Selesai</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-[#047857] tabular-nums sm:text-3xl">
                {kanbanQuery.data.archivedCounts.completed}
              </p>
            </div>
            <div className="pl-4">
              <p className="text-xs font-medium text-muted">Dibatalkan</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-[#B91C1C] tabular-nums sm:text-3xl">
                {kanbanQuery.data.archivedCounts.cancelled}
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-sm">
            <Input
              aria-label="Cari pesanan di dashboard"
              placeholder="Cari kode order, nama, atau nomor telepon..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            aria-pressed={attentionOnly}
            title="Saring order yang butuh cek desain, verifikasi bayar, atau tindak lanjut"
            onClick={() => setAttentionOnly((prev) => !prev)}
            className={`inline-flex min-h-touch items-center gap-2 rounded-[2px] border px-3.5 py-2 font-display text-xs font-medium transition-colors ${
              attentionOnly
                ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                : 'border-line bg-surface text-ink hover:border-ink hover:bg-parchment'
            }`}
          >
            <AlertCircle
              size={15}
              strokeWidth={1.5}
              aria-hidden="true"
              className={attentionOnly ? 'text-[#B45309]' : 'text-muted'}
            />
            <span>Perlu Tindakan</span>
            <span
              className={`rounded-[2px] px-1.5 py-0.5 font-sans text-[11px] font-semibold tabular-nums ${
                attentionOnly
                  ? 'bg-[#D97706] text-white'
                  : attentionCount > 0
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-parchment text-muted'
              }`}
            >
              {attentionCount}
            </span>
          </motion.button>
        </div>
      </section>

      {kanbanQuery.isLoading ? (
        <div className="flex min-h-60 items-center justify-center rounded-[2px] border border-line bg-surface p-10">
          <Spinner label="Memuat dashboard produksi..." />
        </div>
      ) : kanbanQuery.isError ? (
        <ErrorState
          title="Gagal Memuat Dashboard"
          message={
            extractApiError(kanbanQuery.error, 'Tidak dapat memuat antrean produksi.').message
          }
          retry={() => void kanbanQuery.refetch()}
        />
      ) : filteredColumns.length === 0 ? (
        <EmptyState
          title="Belum ada kolom produksi"
          description="Data tahap produksi belum tersedia."
        />
      ) : (
        <>
          {/* Tampilan Mobile / Tablet Kecil (< 1024px) — Filter Tahap Horizontal + Daftar Kartu Vertikal */}
          <section className="space-y-3 lg:hidden">
            <div
              role="tablist"
              aria-label="Tahap produksi"
              className="no-scrollbar -mx-4 flex flex-nowrap gap-2 overflow-x-auto px-4 pb-1"
            >
              {filteredColumns.map((column) => {
                const isActive = activeMobileColumn?.status === column.status;
                return (
                  <button
                    key={column.status}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setMobileStatus(column.status)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 font-display text-xs font-semibold transition-colors ${
                      isActive
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-black/10 bg-white text-ink'
                    }`}
                  >
                    <span>{column.label || getProductionStatusLabel(column.status)}</span>
                    <span className="font-sans text-[11px] tabular-nums opacity-85">
                      ({column.filteredCount})
                    </span>
                  </button>
                );
              })}
            </div>

            {activeMobileColumn ? (
              activeMobileColumn.orders.length === 0 ? (
                <EmptyState
                  title="Tidak ada order pada tahap ini"
                  description={
                    searchTerm || attentionOnly
                      ? 'Coba ubah kata kunci pencarian atau matikan filter tindakan.'
                      : 'Pesanan yang masuk tahap ini akan muncul di sini.'
                  }
                />
              ) : (
                <div className="grid w-full grid-cols-1 gap-3">
                  {activeMobileColumn.orders.map((order) => (
                    <KanbanOrderCard key={order.transactionUuid} order={order} />
                  ))}
                </div>
              )
            ) : null}
          </section>

          {/* Tampilan Desktop — Grid penuh 5 kolom proporsional di xl (termasuk zoom 75%-100%), scroll horizontal mulus di lg */}
          <ScrollReveal>
            <section className="hidden lg:block">
              <div className="flex w-full items-start gap-3.5 overflow-x-auto pb-4 xl:grid xl:grid-cols-5 xl:overflow-visible">
                {filteredColumns.map((column) => (
                  <div
                    key={column.status}
                    className="flex w-[280px] shrink-0 flex-col rounded-[2px] border border-line bg-stone/70 p-3 xl:w-auto xl:min-w-0"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2 px-1 pt-0.5">
                      <h2 className="truncate font-display text-xs font-semibold uppercase tracking-wide text-ink">
                        {column.label || getProductionStatusLabel(column.status)}
                      </h2>
                      <span className="shrink-0 rounded-[2px] border border-line bg-surface px-2 py-0.5 font-sans text-xs font-semibold text-ink tabular-nums">
                        {column.filteredCount}
                      </span>
                    </div>

                    {column.orders.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 py-6 text-center">
                        <span aria-hidden="true" className="h-6 w-px bg-line-strong" />
                        <p className="font-sans text-xs text-ink-muted">Belum ada pesanan</p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {column.orders.map((order) => (
                          <KanbanOrderCard key={order.transactionUuid} order={order} />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </ScrollReveal>
        </>
      )}
    </div>
  );
}
