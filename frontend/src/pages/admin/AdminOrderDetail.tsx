import {
  CANCEL_REQUEST_STATUS,
  FULFILLMENT_TYPE,
  PAYMENT_STATUS,
  PRINT_POSITION_LABELS,
  PRODUCTION_STATUS,
  REFUND_STATUS,
  getFulfillmentLabel,
  getPaymentSchemeLabel,
  getProductionStatusLabel,
  type AdminOrderDetailDto,
  type OrderPaymentDto,
  type ProductionStatus,
} from '@yng/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AdminOrderActionPanels } from '../../components/admin/AdminOrderActionPanels';
import { OrderExtrasSummaryBlock } from '../../components/order/OrderExtrasSummaryBlock';
import { ImageLightboxModal } from '../../components/admin/ImageLightboxModal';
import { getOrderNextStepGuide, isImageFileName } from '../../components/admin/adminOrderHelpers';
import { Badge, DesignBadge, PaymentBadge, ProductionBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorState';
import { IconTooltip } from '../../components/ui/IconTooltip';
import { Textarea } from '../../components/ui/Input';
import { LiveSyncIndicator } from '../../components/ui/LiveSyncIndicator';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/toastContext';
import {
  adminOrderQueryKeys,
  deleteAdminOrderQcPhoto,
  downloadAdminOrderSpkPdf,
  getAdminOrderDetail,
  rejectAdminPayment,
  transitionAdminOrderStatus,
  uploadAdminOrderQcPhotos,
  verifyAdminPayment,
} from '../../services/adminOrderService';
import { formatWibDate, formatWibDateTime } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';
import { formatRupiah, formatWeightGram } from '../../utils/formatRupiah';
import { formatShippingBreakdownLine } from '../../utils/shippingBreakdown';
import { ORDER_POLL_INTERVAL_MS, isFinalOrderStatus } from '../../utils/smartPolling';

const MAX_QC_FILES = 10;
const MAX_QC_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_QC_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface LightboxState {
  url: string;
  title: string;
  subtitle?: string | null;
}

export default function AdminOrderDetail() {
  const { uuid } = useParams<{ uuid: string }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const qcFileInputRef = useRef<HTMLInputElement>(null);

  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [downloadingSpk, setDownloadingSpk] = useState(false);

  // Payment verify / reject
  const [verifyTarget, setVerifyTarget] = useState<OrderPaymentDto | null>(null);
  const [rejectTarget, setRejectTarget] = useState<OrderPaymentDto | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectFormError, setRejectFormError] = useState<string | null>(null);

  // QC upload & delete
  const [selectedQcFiles, setSelectedQcFiles] = useState<File[]>([]);
  const [qcSelectionError, setQcSelectionError] = useState<string | null>(null);
  const [deleteQcTargetId, setDeleteQcTargetId] = useState<number | null>(null);

  const detailQuery = useQuery({
    queryKey: adminOrderQueryKeys.detail(uuid ?? ''),
    queryFn: () => getAdminOrderDetail(uuid ?? ''),
    enabled: Boolean(uuid),
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: (query) =>
      query.state.data && isFinalOrderStatus(query.state.data.productionStatus)
        ? false
        : ORDER_POLL_INTERVAL_MS,
  });

  async function invalidateOrderQueries(targetUuid: string) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: adminOrderQueryKeys.detail(targetUuid) }),
      queryClient.invalidateQueries({ queryKey: adminOrderQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: adminOrderQueryKeys.kanban }),
      queryClient.invalidateQueries({ queryKey: adminOrderQueryKeys.paymentsAll }),
    ]);
  }

  async function handleOrderUpdated(updated: AdminOrderDetailDto) {
    queryClient.setQueryData(adminOrderQueryKeys.detail(updated.transactionUuid), updated);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: adminOrderQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: adminOrderQueryKeys.kanban }),
      queryClient.invalidateQueries({ queryKey: adminOrderQueryKeys.paymentsAll }),
    ]);
  }

  const verifyPaymentMutation = useMutation({
    mutationFn: (payment: OrderPaymentDto) =>
      verifyAdminPayment(payment.paymentUuid, { approve: true }),
    onSuccess: async () => {
      setVerifyTarget(null);
      toast('Pembayaran berhasil diverifikasi.', 'ok');
      if (uuid) await invalidateOrderQueries(uuid);
    },
    onError: (err) => {
      setVerifyTarget(null);
      const parsed = extractApiError(err, 'Gagal memverifikasi pembayaran.');
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  const rejectPaymentMutation = useMutation({
    mutationFn: (input: { payment: OrderPaymentDto; reason: string }) =>
      rejectAdminPayment(input.payment.paymentUuid, { rejectionReason: input.reason }),
    onSuccess: async () => {
      setRejectTarget(null);
      setRejectionReason('');
      setRejectFormError(null);
      toast('Bukti pembayaran ditolak.', 'info');
      if (uuid) await invalidateOrderQueries(uuid);
    },
    onError: (err) => {
      const parsed = extractApiError(err, 'Gagal menolak bukti pembayaran.');
      setRejectFormError(parsed.message);
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  const uploadQcMutation = useMutation({
    mutationFn: (files: File[]) => uploadAdminOrderQcPhotos(uuid ?? '', files),
    onSuccess: async (uploaded) => {
      setSelectedQcFiles([]);
      setQcSelectionError(null);
      if (qcFileInputRef.current) qcFileInputRef.current.value = '';
      toast(`${uploaded.length} foto QC berhasil diunggah.`, 'ok');
      if (uuid) await invalidateOrderQueries(uuid);
    },
    onError: (err) => {
      const parsed = extractApiError(err, 'Gagal mengunggah foto QC.');
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  const deleteQcMutation = useMutation({
    mutationFn: (photoId: number) => deleteAdminOrderQcPhoto(uuid ?? '', photoId),
    onSuccess: async () => {
      setDeleteQcTargetId(null);
      toast('Foto QC berhasil dihapus.', 'info');
      if (uuid) await invalidateOrderQueries(uuid);
    },
    onError: (err) => {
      setDeleteQcTargetId(null);
      const parsed = extractApiError(err, 'Gagal menghapus foto QC.');
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  const quickTransitionMutation = useMutation({
    mutationFn: (toStatus: ProductionStatus) =>
      transitionAdminOrderStatus(uuid ?? '', { toStatus }),
    onSuccess: async (updated) => {
      await handleOrderUpdated(updated);
      toast('Pesanan berhasil dipindahkan ke tahap berikutnya.', 'ok');
    },
    onError: (err) => {
      const parsed = extractApiError(err, 'Gagal memindahkan tahap produksi pesanan.');
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  async function handleDownloadSpk(order: AdminOrderDetailDto) {
    setDownloadingSpk(true);
    try {
      await downloadAdminOrderSpkPdf(order.transactionUuid, order.orderCode);
      toast(`SPK-${order.orderCode}.pdf berhasil diunduh.`, 'ok');
    } catch (err) {
      const parsed = extractApiError(err, 'Gagal mengunduh SPK PDF pesanan.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setDownloadingSpk(false);
    }
  }

  function handleSelectQcFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const fileList = Array.from(event.target.files ?? []);
    if (fileList.length === 0) {
      setSelectedQcFiles([]);
      setQcSelectionError(null);
      return;
    }

    if (fileList.length > MAX_QC_FILES) {
      setQcSelectionError(`Maksimal ${MAX_QC_FILES} foto QC dalam satu kali unggah.`);
      setSelectedQcFiles([]);
      return;
    }

    const invalidType = fileList.find((f) => !ALLOWED_QC_MIME.has(f.type));
    if (invalidType) {
      setQcSelectionError(
        `Format "${invalidType.name}" tidak didukung. Gunakan JPG, PNG, atau WebP.`
      );
      setSelectedQcFiles([]);
      return;
    }

    const oversized = fileList.find((f) => f.size > MAX_QC_FILE_BYTES);
    if (oversized) {
      setQcSelectionError(`Ukuran file "${oversized.name}" melebihi batas maksimal 5 MB.`);
      setSelectedQcFiles([]);
      return;
    }

    setQcSelectionError(null);
    setSelectedQcFiles(fileList);
  }

  async function handleCopyText(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} disalin.`, 'ok');
    } catch {
      toast('Gagal menyalin teks.', 'err');
    }
  }

  function handleSubmitRejectPayment() {
    if (!rejectTarget) return;
    const trimmed = rejectionReason.trim();
    if (trimmed.length < 3) {
      setRejectFormError('Alasan penolakan wajib diisi minimal 3 karakter.');
      return;
    }
    rejectPaymentMutation.mutate({ payment: rejectTarget, reason: trimmed });
  }

  if (!uuid) {
    return (
      <ErrorState
        title="UUID Order Tidak Valid"
        message="Parameter order tidak ditemukan pada alamat halaman."
      />
    );
  }

  if (detailQuery.isLoading) {
    return (
      <div className="flex min-h-72 items-center justify-center rounded-[2px] border border-line bg-surface p-10">
        <Spinner label="Memuat detail order admin..." />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        title="Gagal Memuat Detail Order"
        message={extractApiError(detailQuery.error, 'Data order tidak ditemukan.').message}
        retry={() => void detailQuery.refetch()}
      >
        <div className="mt-4">
          <Link to="/admin/orders" className="btn-secondary inline-flex">
            Kembali ke Daftar Order
          </Link>
        </div>
      </ErrorState>
    );
  }

  const order = detailQuery.data;
  const nextStepGuide = getOrderNextStepGuide(order);
  const pendingProofPayment =
    order.payments.find(
      (payment) => payment.status === PAYMENT_STATUS.PENDING && payment.hasProof
    ) ?? null;

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Header Atas Detail Order */}
      <section className="border-b border-line pb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <Link
            to="/admin/dashboard"
            className="transition-colors hover:text-crimson hover:underline"
          >
            Dashboard
          </Link>
          <span>/</span>
          <Link to="/admin/orders" className="transition-colors hover:text-crimson hover:underline">
            Semua Order
          </Link>
          <span>/</span>
          <span className="order-code font-semibold text-ink">#{order.orderCode}</span>
        </div>

        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="order-code text-2xl font-bold text-ink sm:text-3xl">
                #{order.orderCode}
              </h1>
              <ProductionBadge
                status={order.productionStatus}
                fulfillmentType={order.fulfillmentType}
              />
              <DesignBadge status={order.designStatus} />
              <Badge variant="neutral">{order.source}</Badge>
              <LiveSyncIndicator
                active={!isFinalOrderStatus(order.productionStatus)}
                isFetching={detailQuery.isFetching}
              />
              {order.cancelRequest.status === CANCEL_REQUEST_STATUS.PENDING ? (
                <Badge variant="warn" dot>
                  {order.cancelRequest.refundStatus === REFUND_STATUS.PENDING_TRANSFER
                    ? 'Refund Menunggu Transfer'
                    : 'Pengajuan Batal'}
                </Badge>
              ) : order.cancelRequest.refundStatus === REFUND_STATUS.REFUNDED ? (
                <Badge variant="ok" dot>
                  Refund Selesai
                </Badge>
              ) : null}
            </div>
            <p className="font-sans text-xs text-muted tabular-nums">
              Masuk: {formatWibDateTime(order.createdAt)} · {order.totalQty} pcs ·{' '}
              {getFulfillmentLabel(order.fulfillmentType)} ·{' '}
              {getPaymentSchemeLabel(order.paymentScheme, order.dpPercentSnapshot)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={downloadingSpk}
              onClick={() => void handleDownloadSpk(order)}
            >
              Unduh SPK PDF
            </Button>
            <Link
              to={`/track/${order.transactionUuid}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-touch items-center rounded-sm border border-line-strong bg-surface px-4 font-display text-xs font-semibold text-ink transition-colors hover:border-ink hover:bg-parchment"
            >
              Live Tracker ↗
            </Link>
          </div>
        </div>
      </section>

      {/* Kartu Panduan "Langkah Selanjutnya" */}
      <section className="rounded-[2px] border border-ink bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <p className="eyebrow">Langkah Selanjutnya · {nextStepGuide.stageHeading}</p>
              <p className="mt-1 text-sm font-medium text-ink">{nextStepGuide.summary}</p>
            </div>

            {nextStepGuide.checklist.length > 0 ? (
              <ul className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                {nextStepGuide.checklist.map((item) => (
                  <li
                    key={item.id}
                    className={`flex items-center gap-2.5 rounded-sm border px-3 py-2 text-xs ${
                      item.done
                        ? 'border-[#059669]/25 bg-[#D1FAE5]/55 text-[#047857]'
                        : item.required
                          ? 'border-[#D97706]/30 bg-[#FEF3C7]/60 text-ink'
                          : 'border-line bg-parchment/70 text-muted'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] font-sans text-[11px] font-bold ${
                        item.done
                          ? 'bg-[#059669] text-white'
                          : item.required
                            ? 'bg-[#D97706] text-white'
                            : 'border border-line-strong bg-surface text-muted'
                      }`}
                    >
                      {item.done ? '✓' : '○'}
                    </span>
                    <span className="min-w-0 flex-1 font-medium">
                      {item.label}
                      {!item.required ? (
                        <span className="ml-1 text-[11px] font-normal text-muted">(Opsional)</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {nextStepGuide.primaryAction ? (
            <div className="shrink-0">
              <Button
                type="button"
                variant="crimson"
                disabled={!nextStepGuide.primaryAction.enabled}
                loading={quickTransitionMutation.isPending}
                onClick={() => {
                  if (nextStepGuide.primaryAction) {
                    quickTransitionMutation.mutate(nextStepGuide.primaryAction.toStatus);
                  }
                }}
                className="w-full lg:w-auto"
              >
                {nextStepGuide.primaryAction.label} →
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      {/* Grid Utama 12 Kolom */}
      <div className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Kolom Kiri — Informasi Lengkap Order */}
        <div className="w-full min-w-0 space-y-6 lg:col-span-7 xl:col-span-8">
          {/* 1. Data Pelanggan & Pengiriman (Unmasked) */}
          <section className="rounded-[2px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="eyebrow">Data Pelanggan &amp; Tujuan</p>
                <h2 className="mt-1 font-display text-xl font-semibold text-ink">
                  {order.customerName}
                </h2>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {order.addressIncomplete ? (
                  <Badge variant="err" dot>
                    Alamat Belum Lengkap
                  </Badge>
                ) : null}
                {order.readyToProcess ? (
                  <Badge variant="info" dot>
                    Siap Cetak
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="mt-4 grid w-full grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-xs text-muted">Nomor Telepon</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-sans text-sm font-semibold text-ink tabular-nums">
                    {order.customerWhatsapp}
                  </span>
                  <IconTooltip
                    label="Salin Nomor Telepon"
                    compact
                    tooltipPosition="top"
                    onClick={() => void handleCopyText('Nomor Telepon', order.customerWhatsapp)}
                    className="h-7 w-7 border border-line bg-parchment text-ink hover:border-ink"
                  >
                    <Copy size={13} strokeWidth={1.5} aria-hidden="true" />
                  </IconTooltip>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs text-muted">Metode &amp; Berat Pengiriman</p>
                <p className="text-sm font-medium text-ink">
                  {order.shippingMethod === 'PICKUP'
                    ? 'Ambil di Workshop (Rp 0)'
                    : `${getFulfillmentLabel(order.fulfillmentType)} (${
                        order.shippingCourier
                          ? `${order.courierInfo?.name ?? order.shippingCourier}${
                              order.shippingService ? ` ${order.shippingService}` : ''
                            }`
                          : 'Kurir'
                      })`}
                </p>
                {order.totalWeightGram > 0 || order.shippingEtd ? (
                  <p className="font-sans text-xs text-muted tabular-nums">
                    {order.totalWeightGram > 0 ? formatWeightGram(order.totalWeightGram) : ''}
                    {order.totalWeightGram > 0 && order.shippingEtd ? ' · ' : ''}
                    {order.shippingEtd ? `ETD: ${order.shippingEtd}` : ''}
                  </p>
                ) : null}
              </div>

              {order.fulfillmentType === FULFILLMENT_TYPE.SHIP ? (
                <div className="space-y-1 sm:col-span-2">
                  <p className="text-xs text-muted">Alamat Pengiriman Lengkap</p>
                  {order.fullAddress ? (
                    <p className="text-sm leading-relaxed text-ink">
                      {order.fullAddress}
                      {[order.districtName, order.cityName, order.provinceName, order.postalCode]
                        .filter(Boolean)
                        .join(', ')
                        ? ` — ${[
                            order.districtName,
                            order.cityName,
                            order.provinceName,
                            order.postalCode,
                          ]
                            .filter(Boolean)
                            .join(', ')}`
                        : ''}
                    </p>
                  ) : (
                    <p className="text-sm font-medium text-[#B91C1C]">
                      Alamat pengiriman belum dilengkapi.
                    </p>
                  )}
                </div>
              ) : null}

              <div className="space-y-1">
                <p className="text-xs text-muted">Estimasi Selesai</p>
                <p className="font-sans text-sm font-medium text-ink tabular-nums">
                  {order.estimatedFinishDate
                    ? formatWibDate(order.estimatedFinishDate)
                    : 'Belum ditentukan'}
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-xs text-muted">Kurir, Layanan &amp; Resi</p>
                {order.trackingReceiptNumber ? (
                  <p className="font-sans text-sm font-semibold text-ink tabular-nums">
                    {order.courierInfo?.name ?? order.shippingCourier ?? '-'}
                    {order.shippingService ? ` (${order.shippingService})` : ''} ·{' '}
                    {order.trackingReceiptNumber}
                  </p>
                ) : order.shippingCourier || order.shippingService ? (
                  <p className="text-sm text-ink">
                    {order.courierInfo?.name ?? order.shippingCourier ?? '-'}
                    {order.shippingService ? ` (${order.shippingService})` : ''} ·{' '}
                    <span className="text-muted">Resi belum diinput</span>
                  </p>
                ) : (
                  <p className="text-sm text-muted">Belum diinput</p>
                )}
              </div>
            </div>

            {order.adminNotes ? (
              <div className="mt-4 rounded-sm border border-line bg-parchment/70 p-3 text-xs text-ink">
                <span className="font-semibold">Catatan Admin Internal:</span> {order.adminNotes}
              </div>
            ) : null}

            {order.designReviewNotes ? (
              <div className="mt-3 rounded-sm border border-[#D97706]/30 bg-[#FEF3C7]/60 p-3 text-xs text-ink">
                <span className="font-semibold">Catatan Review Desain:</span>{' '}
                {order.designReviewNotes}
              </div>
            ) : null}

            {order.cancelledReason ? (
              <div className="mt-3 rounded-sm border border-[#DC2626]/25 bg-[#FEE2E2]/70 p-3 text-xs text-[#B91C1C]">
                <p className="font-semibold">Pesanan Dibatalkan: {order.cancelledReason}</p>
                <p className="mt-1 font-sans tabular-nums">
                  Refund tercatat: {formatRupiah(order.refundedAmount)} ·{' '}
                  {formatWibDateTime(order.cancelledAt)}
                </p>
              </div>
            ) : null}
          </section>

          {/* 2. Rincian Item & File Desain */}
          <section className="rounded-[2px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="eyebrow">Spesifikasi Produksi</p>
                <h2 className="mt-1 font-display text-xl font-semibold text-ink">
                  Rincian Item &amp; Desain ({order.items.length})
                </h2>
              </div>
              <span className="font-sans text-sm font-semibold text-ink tabular-nums">
                Total {order.totalQty} pcs
              </span>
            </div>

            <div className="mt-5 space-y-4">
              {order.items.map((item, idx) => (
                <article
                  key={item.id}
                  className="space-y-3 rounded-[2px] border border-line bg-parchment/50 p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-display text-base font-semibold text-ink">
                        <span className="font-sans tabular-nums">{idx + 1}.</span> {item.modelName}{' '}
                        — {item.fabricName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        {item.colorHex ? (
                          <span
                            className="inline-block h-3.5 w-3.5 rounded-full border border-line-strong"
                            style={{ backgroundColor: item.colorHex }}
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="font-medium text-ink">{item.colorName}</span>
                        {item.isCustomColor ? <Badge variant="warn">Warna Custom</Badge> : null}
                        {item.needsDesignHelp ? (
                          <Badge variant="info">Perlu Bantuan Desain</Badge>
                        ) : null}
                      </div>
                    </div>

                    <div className="shrink-0 text-left sm:text-right">
                      <p className="tabular-price text-sm font-bold text-ink">
                        {formatRupiah(item.lineSubtotal)}
                      </p>
                      <p className="tabular-price text-xs text-muted">{item.itemQty} pcs</p>
                    </div>
                  </div>

                  {/* Matriks Ukuran */}
                  <div className="flex flex-wrap gap-1.5">
                    {item.sizes.map((sz) => (
                      <span
                        key={sz.sizeCode}
                        className="rounded-[2px] border border-line bg-surface px-2.5 py-1 font-sans text-xs text-ink tabular-nums"
                      >
                        {sz.sizeCode}: <strong>{sz.qty}</strong>
                        {sz.lockedExtraCharge > 0
                          ? ` (+${formatRupiah(sz.lockedExtraCharge)})`
                          : ''}
                      </span>
                    ))}
                  </div>

                  {item.productionNotes ? (
                    <p className="rounded-sm border border-line bg-surface px-3 py-2 text-xs text-ink">
                      <span className="font-semibold">Catatan Item:</span> {item.productionNotes}
                    </p>
                  ) : null}

                  {/* Titik Sablon & File Desain */}
                  {item.prints.length > 0 ? (
                    <div className="space-y-2 border-t border-line pt-3">
                      <p className="text-xs font-semibold text-ink">
                        Titik Sablon &amp; File Desain ({item.prints.length})
                      </p>
                      <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {item.prints.map((print) => {
                          const canPreview =
                            Boolean(print.designFileUrl) && isImageFileName(print.designFileName);
                          return (
                            <div
                              key={print.id}
                              className="flex items-center justify-between gap-3 rounded-sm border border-line bg-surface p-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-ink">
                                  {PRINT_POSITION_LABELS[print.printPosition]} ·{' '}
                                  <span className="font-sans">{print.printSizeCode}</span>
                                </p>
                                <p className="tabular-price text-[11px] text-muted">
                                  {formatRupiah(print.lockedSpotPrice)}/pcs
                                </p>
                                {print.designFileName ? (
                                  <p className="mt-1 truncate font-sans text-[11px] text-ink">
                                    {print.designFileName}
                                  </p>
                                ) : (
                                  <p className="mt-1 text-[11px] text-muted">Tanpa file</p>
                                )}
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                {canPreview && print.designFileUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLightbox({
                                        url: print.designFileUrl ?? '',
                                        title: `${PRINT_POSITION_LABELS[print.printPosition]} — ${print.designFileName ?? 'Desain'}`,
                                        subtitle: `${item.modelName} (${print.printSizeCode})`,
                                      })
                                    }
                                    className="rounded-sm border border-line-strong px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:border-ink hover:bg-parchment"
                                  >
                                    Pratinjau
                                  </button>
                                ) : null}
                                {print.designFileUrl ? (
                                  <a
                                    href={print.designFileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="rounded-sm bg-ink px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-obsidian-elevated"
                                  >
                                    Unduh ↗
                                  </a>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </section>

          {/* 3. Rincian Tagihan & Daftar Pembayaran */}
          <section className="rounded-[2px] border border-line bg-surface p-5 sm:p-6">
            <p className="eyebrow">Tagihan &amp; Mutasi</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-ink">
              Ringkasan Keuangan &amp; Pembayaran
            </h2>

            <dl className="mt-4 space-y-2 rounded-sm bg-ink p-4 text-sm text-white">
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-300">Subtotal Produksi</dt>
                <dd className="tabular-price font-medium text-white">
                  {formatRupiah(order.subtotalAmount)}
                </dd>
              </div>
              <OrderExtrasSummaryBlock
                extras={order.extras}
                extrasTotal={order.extrasTotal}
                forceIndonesian
              />
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-300">
                  Diskon{order.discountNote ? ` (${order.discountNote})` : ''}
                </dt>
                <dd className="tabular-price font-medium text-white">
                  - {formatRupiah(order.discountAmount)}
                </dd>
              </div>
              <div>
                <div className="flex justify-between gap-2">
                  <dt className="text-neutral-300">Ongkos Kirim</dt>
                  <dd className="tabular-price font-medium text-white">
                    {formatRupiah(order.shippingCost)}
                  </dd>
                </div>
                {(() => {
                  const breakdownLine = formatShippingBreakdownLine({
                    shippingMethod: order.shippingMethod,
                    fulfillmentType: order.fulfillmentType,
                    totalWeightGram: order.totalWeightGram,
                    shippingCost: order.shippingCost,
                  });
                  return breakdownLine ? (
                    <p className="mt-0.5 text-right font-sans text-[11px] text-neutral-400 tabular-nums">
                      {breakdownLine}
                    </p>
                  ) : null;
                })()}
              </div>
              <div className="flex justify-between gap-2 border-t border-white/15 pt-2.5 text-base font-bold text-white">
                <dt>Grand Total</dt>
                <dd className="tabular-price">{formatRupiah(order.grandTotal)}</dd>
              </div>
              <div className="flex justify-between gap-2 pt-0.5">
                <dt className="text-neutral-300">Sisa Tagihan</dt>
                <dd
                  className={`tabular-price font-bold ${
                    order.remainingBalance > 0 ? 'text-[#FCD34D]' : 'text-[#6EE7B7]'
                  }`}
                >
                  {formatRupiah(order.remainingBalance)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 space-y-3 border-t border-line pt-5">
              <h3 className="font-display text-sm font-semibold text-ink">
                Daftar Tagihan (
                <span className="font-sans tabular-nums">{order.payments.length}</span>)
              </h3>

              {order.payments.map((payment) => (
                <div
                  key={payment.paymentUuid}
                  className="flex flex-col gap-3 rounded-sm border border-line bg-parchment/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-semibold text-ink">
                        {payment.paymentStageLabel}
                      </span>
                      <PaymentBadge
                        status={payment.status}
                        proofImagePath={payment.hasProof ? 'has-proof' : null}
                      />
                    </div>
                    <p className="tabular-price text-lg font-bold text-ink">
                      {formatRupiah(payment.amount)}
                    </p>
                    <p className="font-sans text-xs text-muted tabular-nums">
                      {payment.proofUploadedAt
                        ? `Bukti diunggah: ${formatWibDateTime(payment.proofUploadedAt)}`
                        : `Dibuat: ${formatWibDateTime(payment.createdAt)}`}
                      {payment.verifiedAt
                        ? ` · Diverifikasi: ${formatWibDateTime(payment.verifiedAt)}`
                        : ''}
                    </p>
                    {payment.rejectionReason ? (
                      <p className="text-xs font-medium text-[#B91C1C]">
                        Alasan tolak: {payment.rejectionReason}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {payment.hasProof && payment.proofImageUrl ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setLightbox({
                            url: payment.proofImageUrl ?? '',
                            title: `Bukti ${payment.paymentStageLabel} — #${order.orderCode}`,
                            subtitle: formatRupiah(payment.amount),
                          })
                        }
                      >
                        Lihat Bukti
                      </Button>
                    ) : null}

                    {payment.status === PAYMENT_STATUS.PENDING && payment.hasProof ? (
                      <>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => setVerifyTarget(payment)}
                        >
                          Verifikasi
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setRejectTarget(payment);
                            setRejectionReason('');
                            setRejectFormError(null);
                          }}
                        >
                          Tolak
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Foto Hasil QC (Multi Upload & Hapus) */}
          <section className="rounded-[2px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="eyebrow">Quality Control</p>
                <h2 className="mt-1 font-display text-xl font-semibold text-ink">
                  Foto Hasil QC ({order.qcPhotos.length})
                </h2>
              </div>
            </div>

            {order.productionStatus !== PRODUCTION_STATUS.COMPLETED &&
            order.productionStatus !== PRODUCTION_STATUS.CANCELLED ? (
              <div className="mt-4 rounded-sm border border-dashed border-line-strong bg-parchment/70 p-4">
                <label
                  htmlFor="qc-upload-input"
                  className="block font-display text-xs font-semibold text-ink"
                >
                  Unggah Foto QC Baru (JPG, PNG, WebP · Maks 10 file, maks 5 MB/file)
                </label>
                <p className="mt-1 text-[11px] text-muted">
                  Foto QC yang diunggah langsung mengirim notifikasi ke pembeli tanpa menghalangi
                  proses pengiriman.
                </p>
                <div className="mt-2.5 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input
                    ref={qcFileInputRef}
                    id="qc-upload-input"
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSelectQcFiles}
                    className="block w-full text-xs text-muted file:mr-3 file:min-h-touch file:rounded-sm file:border file:border-line-strong file:bg-surface file:px-4 file:font-display file:text-xs file:font-semibold file:text-ink hover:file:border-ink"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={selectedQcFiles.length === 0}
                    loading={uploadQcMutation.isPending}
                    onClick={() => uploadQcMutation.mutate(selectedQcFiles)}
                    className="shrink-0"
                  >
                    Unggah ({selectedQcFiles.length})
                  </Button>
                </div>

                {qcSelectionError ? (
                  <p className="mt-2 text-xs font-medium text-[#B91C1C]" role="alert">
                    {qcSelectionError}
                  </p>
                ) : null}

                {selectedQcFiles.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {selectedQcFiles.map((file) => (
                      <span
                        key={`${file.name}-${file.size}`}
                        className="rounded-[2px] border border-line bg-surface px-3 py-1 font-sans text-[11px] text-ink tabular-nums"
                      >
                        {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {order.qcPhotos.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Belum ada foto QC yang diunggah.</p>
            ) : (
              <div className="mt-4 grid w-full grid-cols-2 gap-3 sm:grid-cols-3">
                {order.qcPhotos.map((photo, index) => (
                  <div
                    key={photo.id}
                    className="group overflow-hidden rounded-sm border border-line bg-stone"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          url: photo.photoUrl,
                          title: `Foto QC #${index + 1} — Order #${order.orderCode}`,
                          subtitle: formatWibDateTime(photo.createdAt),
                        })
                      }
                      className="block w-full overflow-hidden bg-stone"
                    >
                      <img
                        src={photo.photoUrl}
                        alt={`Foto QC #${index + 1}`}
                        className="aspect-square w-full object-cover transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                      />
                    </button>
                    <div className="flex items-center justify-between gap-2 bg-surface px-2.5 py-2">
                      <span className="truncate font-sans text-[11px] text-muted tabular-nums">
                        {formatWibDate(photo.createdAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteQcTargetId(photo.id)}
                        className="text-xs font-semibold text-[#B91C1C] transition-colors hover:underline"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. Riwayat Status Produksi */}
          <section className="rounded-[2px] border border-line bg-surface p-5 sm:p-6">
            <p className="eyebrow">Audit Log</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-ink">
              Riwayat Status ({order.statusHistory.length})
            </h2>

            {order.statusHistory.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Belum ada catatan riwayat perubahan status.</p>
            ) : (
              <ol className="mt-4 space-y-3 border-l border-line pl-4">
                {order.statusHistory.map((entry, idx) => (
                  <li key={`${entry.createdAt}-${idx}`} className="relative space-y-0.5">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border border-white bg-ink"
                    />
                    <p className="font-display text-xs font-bold text-ink">
                      {getProductionStatusLabel(
                        entry.toStatus as AdminOrderDetailDto['productionStatus'],
                        order.fulfillmentType
                      )}
                    </p>
                    <p className="text-[11px] text-muted tabular-nums">
                      {formatWibDateTime(entry.createdAt)}
                    </p>
                    {entry.notes ? <p className="text-xs text-ink">{entry.notes}</p> : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {/* Kolom Kanan — Panel Aksi Operasional Kontekstual & Sticky */}
        <aside
          id="admin-order-action-panels"
          className="w-full min-w-0 lg:sticky lg:top-28 lg:self-start lg:col-span-5 xl:col-span-4"
        >
          <AdminOrderActionPanels
            key={`${order.transactionUuid}:${order.updatedAt}`}
            order={order}
            onUpdated={handleOrderUpdated}
          />
        </aside>
      </div>

      {/* Mobile Sticky Bottom Action Bar (< lg) — Verifikasi 1-Ibu-Jari */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-[#FAF9F6]/95 px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between gap-3">
          {pendingProofPayment ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-[#B45309]">
                  {pendingProofPayment.paymentStageLabel}
                </p>
                <p className="tabular-price truncate font-display text-sm font-bold text-ink">
                  {formatRupiah(pendingProofPayment.amount)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {pendingProofPayment.proofImageUrl ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setLightbox({
                        url: pendingProofPayment.proofImageUrl ?? '',
                        title: `Bukti ${pendingProofPayment.paymentStageLabel} — #${order.orderCode}`,
                        subtitle: formatRupiah(pendingProofPayment.amount),
                      })
                    }
                  >
                    Bukti
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="crimson"
                  size="sm"
                  onClick={() => setVerifyTarget(pendingProofPayment)}
                >
                  Verifikasi Bayar
                </Button>
              </div>
            </>
          ) : nextStepGuide.primaryAction?.enabled ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  {nextStepGuide.stageHeading}
                </p>
                <p className="truncate text-xs font-medium text-ink">{nextStepGuide.summary}</p>
              </div>
              <Button
                type="button"
                variant="crimson"
                size="sm"
                loading={quickTransitionMutation.isPending}
                onClick={() => {
                  if (nextStepGuide.primaryAction) {
                    quickTransitionMutation.mutate(nextStepGuide.primaryAction.toStatus);
                  }
                }}
              >
                {nextStepGuide.primaryAction.label} →
              </Button>
            </>
          ) : nextStepGuide.primaryAction ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  {nextStepGuide.stageHeading}
                </p>
                <p className="truncate text-xs font-medium text-ink">{nextStepGuide.summary}</p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  document
                    .getElementById('admin-order-action-panels')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                Panel Aksi ↓
              </Button>
            </>
          ) : (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-xs font-semibold text-ink">
                  #{order.orderCode}
                </p>
                <p className="truncate text-[11px] text-ink-muted">
                  {getProductionStatusLabel(order.productionStatus, order.fulfillmentType)}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={downloadingSpk}
                onClick={() => void handleDownloadSpk(order)}
              >
                Unduh SPK PDF
              </Button>
            </>
          )}
        </div>
      </div>

      <ImageLightboxModal
        open={Boolean(lightbox)}
        imageUrl={lightbox?.url ?? null}
        title={lightbox?.title ?? 'Pratinjau Gambar'}
        subtitle={lightbox?.subtitle}
        onClose={() => setLightbox(null)}
      />

      <ConfirmDialog
        open={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        onConfirm={() => {
          if (verifyTarget) verifyPaymentMutation.mutate(verifyTarget);
        }}
        title="Verifikasi Pembayaran"
        message={
          verifyTarget
            ? `Konfirmasi verifikasi pembayaran ${verifyTarget.paymentStageLabel} sebesar ${formatRupiah(verifyTarget.amount)}?`
            : ''
        }
        confirmLabel="Ya, Verifikasi"
        loading={verifyPaymentMutation.isPending}
      />

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => {
          if (!rejectPaymentMutation.isPending) setRejectTarget(null);
        }}
        title="Tolak Bukti Pembayaran"
        size="sm"
        footer={
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={rejectPaymentMutation.isPending}
              onClick={() => setRejectTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={rejectPaymentMutation.isPending}
              onClick={handleSubmitRejectPayment}
            >
              Tolak Bukti
            </Button>
          </div>
        }
      >
        <Textarea
          label="Alasan Penolakan"
          placeholder="Contoh: Nominal transfer tidak sesuai atau bukti transfer terpotong."
          rows={3}
          value={rejectionReason}
          onChange={(event) => {
            setRejectionReason(event.target.value);
            if (rejectFormError) setRejectFormError(null);
          }}
          error={rejectFormError ?? undefined}
          hint="Minimal 3 karakter."
        />
      </Modal>

      <ConfirmDialog
        open={deleteQcTargetId !== null}
        onClose={() => setDeleteQcTargetId(null)}
        onConfirm={() => {
          if (deleteQcTargetId !== null) deleteQcMutation.mutate(deleteQcTargetId);
        }}
        title="Hapus Foto QC"
        message="Foto QC yang dihapus akan hilang dari detail order dan Live Tracker pelanggan."
        confirmLabel="Hapus Foto"
        variant="danger"
        loading={deleteQcMutation.isPending}
      />
    </div>
  );
}
