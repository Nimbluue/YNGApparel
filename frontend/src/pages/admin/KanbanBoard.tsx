import {
  CANCEL_REQUEST_STATUS,
  DESIGN_STATUS,
  getFulfillmentLabel,
  getProductionStatusLabel,
  type AdminOrderCardDto,
  type ProductionStatus,
} from '@yng/shared';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { AlertCircle, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminRefreshButton } from '../../components/admin/AdminRefreshButton';
import { Badge, DesignBadge, PaymentBadge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input } from '../../components/ui/Input';
import { Spinner } from '../../components/ui/Spinner';
import { adminOrderQueryKeys, getAdminKanbanBoard } from '../../services/adminOrderService';
import { formatWibDate } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';
import { formatRupiah } from '../../utils/formatRupiah';
import { STUDIO_EASE } from '../../utils/motion';

const CARD_MOTION = { duration: 0.18, ease: STUDIO_EASE };

function orderNeedsAttention(order: AdminOrderCardDto): boolean {
  return (
    order.hasPendingProof ||
    order.designStatus === DESIGN_STATUS.NEED_REVISION ||
    order.addressIncomplete ||
    order.readyToProcess ||
    order.cancelRequestStatus === CANCEL_REQUEST_STATUS.PENDING
  );
}

interface KanbanOrderCardProps {
  order: AdminOrderCardDto;
}

function KanbanOrderCard({ order }: KanbanOrderCardProps) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={CARD_MOTION}
      className="w-full min-w-0 rounded-sm border border-line bg-surface p-3.5 shadow-[0_1px_2px_rgba(20,20,19,0.04)] transition-all duration-150 hover:-translate-y-[1px] hover:border-ink/25 hover:shadow-[0_4px_12px_rgba(20,20,19,0.07)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            to={`/admin/orders/${order.transactionUuid}`}
            className="font-mono text-sm font-bold tracking-wider text-ink tabular-nums underline-offset-4 transition-colors hover:text-crimson hover:underline"
          >
            #{order.orderCode}
          </Link>
          <p className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
            {formatWibDate(order.createdAt)} · {order.totalQty} pcs ·{' '}
            {getFulfillmentLabel(order.fulfillmentType)}
          </p>
        </div>

        <span className="shrink-0 rounded-sm border border-line bg-parchment px-2 py-0.5 font-mono text-[10px] font-medium text-ink tabular-nums">
          QC {order.qcPhotoCount}
        </span>
      </div>

      <div className="mt-2.5 border-t border-line pt-2.5">
        <p className="truncate font-display text-sm font-semibold text-ink">{order.customerName}</p>
        <p className="mt-0.5 truncate font-mono text-[11px] text-muted tabular-nums">
          {order.customerWhatsapp}
        </p>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1">
        <DesignBadge status={order.designStatus} />
        {order.initialPaymentStatus ? (
          <PaymentBadge
            status={order.initialPaymentStatus}
            proofImagePath={order.initialPaymentHasProof ? 'has-proof' : null}
          />
        ) : null}
        {order.hasPendingProof ? (
          <Badge variant="warn" dot>
            Bukti Baru
          </Badge>
        ) : null}
        {order.readyToProcess ? (
          <Badge variant="info" dot>
            Siap Cetak
          </Badge>
        ) : null}
        {order.addressIncomplete ? (
          <Badge variant="err" dot>
            Alamat Belum Lengkap
          </Badge>
        ) : null}
        {order.hasCustomColor ? <Badge variant="neutral">Warna Custom</Badge> : null}
        {order.cancelRequestStatus === CANCEL_REQUEST_STATUS.PENDING ? (
          <Badge variant="warn" dot>
            Pengajuan Batal
          </Badge>
        ) : null}
      </div>

      <div className="mt-2.5 flex items-end justify-between gap-2 border-t border-line pt-2.5">
        <div className="min-w-0">
          <p className="text-[11px] text-muted">Total</p>
          <p className="tabular-price text-sm font-semibold text-ink">
            {formatRupiah(order.grandTotal)}
          </p>
          {order.remainingBalance > 0 ? (
            <p className="tabular-price text-[11px] font-medium text-[#B45309]">
              Sisa {formatRupiah(order.remainingBalance)}
            </p>
          ) : (
            <p className="text-[11px] font-medium text-[#047857]">Lunas</p>
          )}
        </div>

        <Link
          to={`/admin/orders/${order.transactionUuid}`}
          className="inline-flex min-h-touch shrink-0 items-center rounded-sm border border-ink px-3 font-display text-xs font-semibold text-ink transition-colors hover:bg-ink hover:text-white"
        >
          Detail →
        </Link>
      </div>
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
    <div className="w-full min-w-0 space-y-6">
      <section className="rounded-sm border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)] sm:p-7">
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
              label="Muat Ulang Papan Kanban"
              isFetching={kanbanQuery.isFetching}
              onClick={() => void kanbanQuery.refetch()}
            />
          </div>
        </div>

        {kanbanQuery.data ? (
          <div className="mt-6 grid w-full grid-cols-3 gap-2.5 border-t border-line pt-5 sm:gap-4">
            <div className="rounded-sm border border-ink bg-ink p-3 text-white sm:p-4">
              <div className="mb-2 h-[2px] w-6 bg-crimson" aria-hidden="true" />
              <p className="text-xs text-neutral-300">Aktif Produksi</p>
              <p className="tabular-price mt-1 text-xl font-bold text-white sm:text-2xl">
                {totalActiveOrders}
              </p>
            </div>
            <div className="rounded-sm border border-line bg-parchment/70 p-3 sm:p-4">
              <p className="text-xs text-muted">Selesai</p>
              <p className="tabular-price mt-1 text-xl font-bold text-[#047857] sm:text-2xl">
                {kanbanQuery.data.archivedCounts.completed}
              </p>
            </div>
            <div className="rounded-sm border border-line bg-parchment/70 p-3 sm:p-4">
              <p className="text-xs text-muted">Dibatalkan</p>
              <p className="tabular-price mt-1 text-xl font-bold text-[#B91C1C] sm:text-2xl">
                {kanbanQuery.data.archivedCounts.cancelled}
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-sm">
            <Input
              aria-label="Cari pesanan di papan Kanban"
              placeholder="Cari kode order, nama, atau WhatsApp..."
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
            className={`inline-flex min-h-touch items-center gap-2 rounded-sm border px-3.5 py-2 font-display text-xs font-semibold transition-colors ${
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
              className={`rounded-sm px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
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
        <div className="flex min-h-60 items-center justify-center rounded-sm border border-line bg-surface p-10 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
          <Spinner label="Memuat papan Kanban produksi..." />
        </div>
      ) : kanbanQuery.isError ? (
        <ErrorState
          title="Gagal Memuat Papan Kanban"
          message={extractApiError(kanbanQuery.error, 'Tidak dapat memuat antrean Kanban.').message}
          retry={() => void kanbanQuery.refetch()}
        />
      ) : filteredColumns.length === 0 ? (
        <EmptyState
          title="Belum ada kolom Kanban"
          description="Data tahap produksi belum tersedia."
        />
      ) : (
        <>
          {/* Tampilan Mobile / Tablet Kecil (< 1024px) — Tab tahap + daftar vertikal penuh */}
          <section className="space-y-4 lg:hidden">
            <div
              role="tablist"
              aria-label="Tahap produksi Kanban"
              className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                    className={`inline-flex min-h-touch shrink-0 items-center gap-2 rounded-sm border px-4 py-2 font-display text-xs font-semibold transition-colors ${
                      isActive
                        ? 'border-ink bg-ink text-white'
                        : 'border-line bg-surface text-ink hover:border-ink'
                    }`}
                  >
                    <span className="whitespace-nowrap">
                      {column.label || getProductionStatusLabel(column.status)}
                    </span>
                    <span
                      className={`rounded-sm px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                        isActive ? 'bg-white text-ink' : 'bg-parchment text-muted'
                      }`}
                    >
                      {column.filteredCount}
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
          <section className="hidden lg:block">
            <div className="flex w-full items-start gap-3.5 overflow-x-auto pb-4 xl:grid xl:grid-cols-5 xl:overflow-visible">
              {filteredColumns.map((column) => (
                <div
                  key={column.status}
                  className="flex w-[280px] shrink-0 flex-col rounded-sm border border-line bg-[#ECE8DF] p-3 xl:w-auto xl:min-w-0"
                >
                  <div className="mb-3 flex items-center justify-between gap-2 px-1 pt-0.5">
                    <h2 className="truncate font-display text-xs font-bold uppercase tracking-wide text-ink">
                      {column.label || getProductionStatusLabel(column.status)}
                    </h2>
                    <span className="shrink-0 rounded-sm border border-line bg-surface px-2 py-0.5 font-mono text-xs font-semibold text-ink tabular-nums">
                      {column.filteredCount}
                    </span>
                  </div>

                  {column.orders.length === 0 ? (
                    <div className="rounded-sm border border-dashed border-line-strong bg-surface/80 px-4 py-8 text-center text-xs text-muted">
                      Tidak ada pesanan di tahap ini.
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
        </>
      )}
    </div>
  );
}
