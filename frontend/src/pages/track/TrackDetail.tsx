import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  buildTrackingUrl,
  FULFILLMENT_TYPE,
  PRODUCTION_STATUS,
  type CustomerCancelOrderRequestDto,
  type PublicGarmentModelDto,
} from '@yng/shared';
import { Copy, PackageCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { OrderCancellationSection } from '../../components/order/OrderCancellationSection';
import { OrderExtrasSummaryBlock } from '../../components/order/OrderExtrasSummaryBlock';
import {
  OrderPaymentActionCard,
  type SubmitPaymentProofInput,
} from '../../components/order/OrderPaymentActionCard';
import { OrderProgressStepper } from '../../components/order/OrderProgressStepper';
import { OrderStatusTimeline } from '../../components/order/OrderStatusTimeline';
import { PaymentDeadlineCountdown } from '../../components/order/PaymentDeadlineCountdown';
import { ScrollReveal } from '../../components/motion/MotionPrimitives';
import { Badge, DesignBadge, ProductionBadge } from '../../components/ui/Badge';
import { EditorialBackBar } from '../../components/ui/EditorialBackBar';
import { ErrorState } from '../../components/ui/ErrorState';
import { LiveSyncIndicator } from '../../components/ui/LiveSyncIndicator';
import { Modal } from '../../components/ui/Modal';
import { CardSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  catalogQueryKeys,
  getCatalogConfig,
  getCatalogModels,
} from '../../services/catalogService';
import {
  cancelTrackerOrder,
  getTrackOrderByUuid,
  lookupTrackOrder,
  trackerQueryKeys,
  uploadTrackerPaymentProof,
} from '../../services/trackerService';
import { extractApiError } from '../../utils/apiError';
import { formatRupiah, formatWeightGram } from '../../utils/formatRupiah';
import { formatShippingBreakdownLine } from '../../utils/shippingBreakdown';
import { ORDER_POLL_INTERVAL_MS, isFinalOrderStatus } from '../../utils/smartPolling';
import {
  formatLocalizedShippingCostLabel,
  formatLocalizedWibDate,
  formatLocalizedWibDateTime,
  getLocalizedFulfillmentLabel,
  getLocalizedPaymentSchemeLabel,
  getLocalizedPrintPositionLabel,
  getLocalizedProductionStatusLabel,
} from '../../utils/localizedLabels';
import { resolveModelColorImageUrl } from '../../utils/modelColors';
import {
  buildRecentTrackSummary,
  getRecentTracks,
  saveRecentTrack,
} from '../../utils/recentTracks';
import { buildWaLink } from '../../utils/whatsapp';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function TrackDetail() {
  const { uuid = '' } = useParams<{ uuid: string }>();
  const { isGuest } = useAuth();
  const isAuthenticated = !isGuest;
  const { locale, t, pick } = useLanguage();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const isUuidParam = UUID_REGEX.test(uuid);

  const lookupCredentials = useMemo(() => {
    const rawState = location.state as {
      lookupCredentials?: { code?: unknown; whatsappLast4?: unknown };
    } | null;
    const stateCode =
      typeof rawState?.lookupCredentials?.code === 'string'
        ? rawState.lookupCredentials.code
        : null;
    const stateLast4 =
      typeof rawState?.lookupCredentials?.whatsappLast4 === 'string'
        ? rawState.lookupCredentials.whatsappLast4
        : null;
    if (stateCode && stateLast4) {
      return { code: stateCode, whatsappLast4: stateLast4 };
    }

    if (!isUuidParam && uuid.trim().length > 0) {
      const normalizedCode = uuid.trim().toUpperCase();
      const cached = getRecentTracks().find((entry) => entry.orderCode === normalizedCode);
      if (cached) {
        return { code: cached.orderCode, whatsappLast4: cached.phoneLast4 };
      }
    }

    return null;
  }, [isUuidParam, location.state, uuid]);

  const orderQuery = useQuery({
    queryKey: trackerQueryKeys.detail(uuid),
    queryFn: () => {
      if (isUuidParam) {
        return getTrackOrderByUuid(uuid);
      }
      if (lookupCredentials) {
        return lookupTrackOrder({
          code: lookupCredentials.code,
          whatsappLast4: lookupCredentials.whatsappLast4,
        });
      }
      return Promise.reject(
        new Error(
          pick(
            'Kredensial pelacakan tidak ditemukan. Silakan cari ulang kode pesanan.',
            'Tracking credentials not found. Please look up your order code again.'
          )
        )
      );
    },
    enabled: uuid.length > 0,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: (query) =>
      query.state.data && isFinalOrderStatus(query.state.data.productionStatus)
        ? false
        : ORDER_POLL_INTERVAL_MS,
  });

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.config,
    queryFn: getCatalogConfig,
  });

  const modelsQuery = useQuery({
    queryKey: catalogQueryKeys.models,
    queryFn: getCatalogModels,
    retry: false,
  });

  const order = orderQuery.data ?? null;

  const modelByName = useMemo(() => {
    const map = new Map<string, PublicGarmentModelDto>();
    for (const model of modelsQuery.data ?? []) {
      map.set(model.name.trim().toLowerCase(), model);
    }
    return map;
  }, [modelsQuery.data]);

  useEffect(() => {
    if (!order) return;
    const last4 =
      lookupCredentials?.whatsappLast4 ?? order.customerWhatsappMasked.replace(/\D/g, '').slice(-4);
    if (/^[0-9]{4}$/.test(last4)) {
      saveRecentTrack({
        orderCode: order.orderCode,
        phoneLast4: last4,
        summary: buildRecentTrackSummary(order),
      });
    }
  }, [lookupCredentials?.whatsappLast4, order]);

  const uploadMutation = useMutation({
    mutationFn: uploadTrackerPaymentProof,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: trackerQueryKeys.detail(uuid) });
      setUploadError(null);
      toast(
        pick(
          'Bukti pembayaran berhasil diunggah. Menunggu verifikasi admin.',
          'Payment proof uploaded. Awaiting admin verification.'
        ),
        'ok'
      );
    },
    onError: (err) => {
      const parsed = extractApiError(
        err,
        pick('Gagal mengunggah bukti pembayaran.', 'Failed to upload payment proof.')
      );
      setUploadError(parsed.message);
      toast(parsed.message, 'err');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (payload: CustomerCancelOrderRequestDto) =>
      cancelTrackerOrder(order?.transactionUuid ?? uuid, {
        ...payload,
        ...(lookupCredentials
          ? {
              code: lookupCredentials.code,
              whatsappLast4: lookupCredentials.whatsappLast4,
            }
          : {}),
      }),
    onSuccess: async (res) => {
      queryClient.setQueryData(trackerQueryKeys.detail(uuid), res.order);
      await queryClient.invalidateQueries({ queryKey: trackerQueryKeys.all });
      toast(
        res.action === 'INSTANT_CANCELLED'
          ? t('cancel.instantSuccessToast')
          : t('cancel.requestSuccessToast'),
        'ok'
      );
    },
    onError: (err) => {
      const parsed = extractApiError(
        err,
        pick('Gagal memproses pembatalan pesanan.', 'Failed to process order cancellation.')
      );
      toast(parsed.message, 'err');
    },
  });

  async function copyToClipboard(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(pick(`${label} berhasil disalin.`, `${label} copied.`), 'ok');
    } catch {
      toast(
        pick(
          `Tidak dapat menyalin otomatis. Salin manual: ${text}`,
          `Could not copy automatically. Copy manually: ${text}`
        ),
        'warn'
      );
    }
  }

  function handleSubmitProof(payload: SubmitPaymentProofInput) {
    if (!order) return;
    setUploadError(null);
    uploadMutation.mutate({
      transactionUuid: order.transactionUuid,
      paymentUuid: payload.paymentUuid,
      paymentMethod: payload.paymentMethod,
      paymentAccountId: payload.paymentAccountId,
      file: payload.file,
      code: lookupCredentials?.code ?? null,
      whatsappLast4: lookupCredentials?.whatsappLast4 ?? null,
    });
  }

  if (orderQuery.isLoading) {
    return (
      <div className="w-full space-y-6">
        <div className="space-y-2 border-b border-line pb-5">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-9 w-72" />
        </div>
        <Skeleton className="h-28 w-full rounded-sm" />
        <div className="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="w-full min-w-0 space-y-4 lg:col-span-7">
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <div className="w-full min-w-0 space-y-4 lg:col-span-5">
            <CardSkeleton />
          </div>
        </div>
      </div>
    );
  }

  if (orderQuery.error || !order) {
    const parsed = extractApiError(
      orderQuery.error,
      pick('Tautan tracker pesanan tidak ditemukan.', 'Order tracker link not found.')
    );
    return (
      <div className="mx-auto max-w-2xl py-6">
        <ErrorState
          eyebrow={t('common.errorEyebrow')}
          retryLabel={t('common.retry')}
          title={pick('Pesanan tidak ditemukan', 'Order not found')}
          message={parsed.message}
          retry={() => void orderQuery.refetch()}
        />
        <div className="mt-4 text-center">
          <Link to="/track" className="btn-secondary">
            {pick('Cari dengan Kode Pesanan Lain', 'Search Another Order Code')}
          </Link>
        </div>
      </div>
    );
  }

  const magicLinkUrl = `${window.location.origin}/track/${order.transactionUuid}`;
  const courierTrackingUrl =
    order.trackingUrl ?? buildTrackingUrl(order.shippingCourier, order.trackingReceiptNumber);
  const adminWhatsapp = configQuery.data?.adminWhatsapp ?? '';
  const statusLabel = getLocalizedProductionStatusLabel(
    order.productionStatus,
    order.fulfillmentType,
    locale
  );
  const waInquiryText = pick(
    `Halo YNG Apparel, saya ingin menanyakan progres pesanan ${order.orderCode} (status: ${statusLabel}).`,
    `Hello YNG Apparel, I would like to ask about order ${order.orderCode} (status: ${statusLabel}).`
  );
  const waInquiryHref = adminWhatsapp ? buildWaLink(adminWhatsapp, waInquiryText) : null;

  const activeLightboxPhoto =
    lightboxIndex !== null && order.qcPhotos[lightboxIndex] ? order.qcPhotos[lightboxIndex] : null;

  return (
    <div className="w-full space-y-6 pb-10">
      <EditorialBackBar
        fallbackTo="/track"
        breadcrumbs={[
          { label: t('breadcrumb.home'), to: '/' },
          { label: t('breadcrumb.track'), to: '/track' },
          { label: order.orderCode },
        ]}
        rightSlot={
          <>
            <button
              type="button"
              onClick={() =>
                void copyToClipboard(magicLinkUrl, pick('Magic link tracker', 'Tracker magic link'))
              }
              className="btn-secondary px-4 text-xs"
            >
              {pick('Salin Magic Link', 'Copy Magic Link')}
            </button>
            {waInquiryHref ? (
              <a
                href={waInquiryHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary px-4 text-xs"
              >
                {pick('Tanya via WhatsApp', 'Ask via WhatsApp')}
              </a>
            ) : null}
          </>
        }
      />

      {/* Header & Identitas Tersamarkan */}
      <header className="space-y-3 border-b border-line pb-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2">
            <p className="eyebrow">
              YNG Studio · {pick('Live Tracker Publik', 'Public Live Tracker')}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start sm:gap-2.5">
              <h1 className="order-code text-2xl font-bold text-ink sm:text-3xl">
                {order.orderCode}
              </h1>
              <button
                type="button"
                onClick={() =>
                  void copyToClipboard(order.orderCode, pick('Kode pesanan', 'Order code'))
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[2px] border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors duration-[180ms] hover:border-ink hover:bg-parchment"
              >
                <Copy size={13} strokeWidth={1.5} aria-hidden="true" />
                <span>{t('order.copyCode')}</span>
              </button>
            </div>
            {order.paymentDeadlineAt ? (
              <div className="pt-0.5">
                <PaymentDeadlineCountdown deadlineAt={order.paymentDeadlineAt} variant="badge" />
              </div>
            ) : null}
            <p className="tabular-price text-xs leading-relaxed text-ink-muted">
              {pick('Dibuat', 'Created')} {formatLocalizedWibDateTime(order.createdAt, locale)} ·{' '}
              {getLocalizedFulfillmentLabel(order.fulfillmentType, locale)} ·{' '}
              {getLocalizedPaymentSchemeLabel(order.paymentScheme, order.dpPercentSnapshot, locale)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LiveSyncIndicator
              active={!isFinalOrderStatus(order.productionStatus)}
              isFetching={orderQuery.isFetching}
              locale={locale}
            />
            <ProductionBadge
              status={order.productionStatus}
              fulfillmentType={order.fulfillmentType}
              locale={locale}
            />
            <DesignBadge status={order.designStatus} locale={locale} />
          </div>
        </div>

        {/* Kartu Data Pemesan Tersamarkan */}
        <div className="grid w-full grid-cols-1 gap-3 rounded-sm border border-line bg-surface p-4 text-xs sm:grid-cols-3">
          <div className="min-w-0">
            <p className="text-ink-muted">{pick('Pemesan', 'Customer')}</p>
            <p className="mt-0.5 truncate font-semibold text-ink">{order.customerNameMasked}</p>
          </div>
          <div className="min-w-0">
            <p className="text-ink-muted">{pick('Telepon Terdaftar', 'Registered Phone')}</p>
            <p className="tabular-price mt-0.5 font-semibold text-ink">
              {order.customerWhatsappMasked}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-ink-muted">
              {order.fulfillmentType === FULFILLMENT_TYPE.SHIP
                ? pick('Kota Tujuan', 'Destination')
                : pick('Pengambilan', 'Pickup')}
            </p>
            <p className="mt-0.5 truncate font-semibold text-ink">
              {order.fulfillmentType === FULFILLMENT_TYPE.PICKUP
                ? pick('Workshop YNG Apparel, Batam', 'YNG Apparel Workshop, Batam')
                : (order.addressSummaryMasked ??
                  pick('Kota tujuan belum dilengkapi', 'Destination city not set'))}
            </p>
          </div>
        </div>
      </header>

      {/* Stepper Progres 5-Tahap */}
      <OrderProgressStepper
        productionStatus={order.productionStatus}
        fulfillmentType={order.fulfillmentType}
        payments={order.payments}
        cancelledReason={order.cancelledReason}
        estimatedFinishDate={order.estimatedFinishDate}
      />

      <div className="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Kolom Kiri: Kartu Aksi Pembayaran, Galeri Foto QC, & Spesifikasi Item */}
        <div className="w-full min-w-0 space-y-6 lg:col-span-7">
          <OrderPaymentActionCard
            payments={order.payments}
            paymentAccounts={order.paymentAccounts}
            productionStatus={order.productionStatus}
            dpPercentSnapshot={order.dpPercentSnapshot}
            shippingCost={order.shippingCost}
            paymentDeadlineAt={order.paymentDeadlineAt}
            isUploading={uploadMutation.isPending}
            uploadError={uploadError}
            onClearUploadError={() => setUploadError(null)}
            onCopy={(text, label) => void copyToClipboard(text, label)}
            onSubmitProof={handleSubmitProof}
          />

          {/* Galeri Foto QC */}
          <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
              <div>
                <p className="eyebrow">Quality Control</p>
                <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                  {pick('Galeri Foto QC', 'QC Photo Gallery')} ({order.qcPhotos.length})
                </h2>
              </div>
              {order.qcPhotos.length > 0 ? (
                <span className="text-xs text-ink-muted">
                  {pick('Klik foto untuk memperbesar', 'Click photo to enlarge')}
                </span>
              ) : null}
            </div>

            {order.qcPhotos.length === 0 ? (
              <p className="mt-4 rounded-sm border border-line bg-parchment px-4 py-4 text-xs leading-relaxed text-ink-muted">
                {pick(
                  'Foto hasil Quality Control belum diunggah. Foto akan muncul di sini setelah tahap Pressing & QC dikerjakan oleh tim workshop.',
                  'Quality Control photos have not been uploaded yet. Photos will appear here once Pressing & QC is completed at our workshop.'
                )}
              </p>
            ) : (
              <div className="mt-4 grid w-full grid-cols-2 gap-3 sm:grid-cols-3">
                {order.qcPhotos.map((photo, idx) => (
                  <button
                    key={`${photo.createdAt}-${idx}`}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="group relative aspect-square w-full overflow-hidden rounded-sm border border-line bg-stone text-left transition-colors hover:border-ink"
                  >
                    <img
                      src={photo.photoUrl}
                      alt={pick(`Foto QC #${idx + 1}`, `QC Photo #${idx + 1}`)}
                      className="h-full w-full object-cover transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                    />
                    <span className="tabular-price absolute bottom-2 left-2 rounded-sm bg-obsidian/85 px-2.5 py-0.5 font-sans text-[11px] font-medium text-white">
                      QC #{idx + 1}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Spesifikasi Item */}
          <ScrollReveal>
            <section className="rounded-[2px] border border-line bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                <div>
                  <p className="eyebrow">
                    {pick('Spesifikasi Produksi', 'Production Specifications')}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                    {pick('Spesifikasi Item & Sablon', 'Item Specifications & Prints')} (
                    {order.items.length})
                  </h2>
                </div>
                <span className="tabular-price font-sans text-xs font-semibold text-ink-muted">
                  {order.totalQty} pcs
                </span>
              </div>

              {order.designReviewNotes ? (
                <div className="mt-4 rounded-sm border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-status-warn">
                  <strong>{pick('Catatan Desain:', 'Design Notes:')}</strong>{' '}
                  {order.designReviewNotes}
                </div>
              ) : null}

              <div className="mt-4 space-y-4">
                {order.items.map((item, idx) => {
                  const matchedModel = modelByName.get(item.modelName.trim().toLowerCase());
                  const thumbUrl = resolveModelColorImageUrl(matchedModel, item.colorName);

                  return (
                    <article
                      key={`${order.transactionUuid}-track-item-${idx}`}
                      className="rounded-sm border border-line bg-parchment/75 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <div className="aspect-[3/4] w-14 shrink-0 overflow-hidden rounded-sm border border-line bg-stone sm:w-16">
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={item.modelName}
                                className="h-full w-full object-cover object-center"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center font-display text-xs font-bold uppercase tracking-wider text-ink-muted">
                                {item.modelName.slice(0, 2)}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-base font-semibold text-ink">
                                {item.modelName}
                              </h3>
                              {item.isCustomColor ? (
                                <Badge variant="warn">{pick('Warna Custom', 'Custom Color')}</Badge>
                              ) : null}
                            </div>
                            <p className="mt-1 text-xs text-ink-muted">
                              {pick('Bahan:', 'Fabric:')}{' '}
                              <span className="font-medium text-ink">{item.fabricName}</span> ·{' '}
                              {pick('Warna:', 'Color:')}{' '}
                              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                                {item.colorHex ? (
                                  <span
                                    className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                                    style={{ backgroundColor: item.colorHex }}
                                    aria-hidden="true"
                                  />
                                ) : null}
                                <span>{item.colorName}</span>
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="tabular-price text-base font-bold text-ink">
                            {formatRupiah(item.lineSubtotal)}
                          </p>
                          <p className="tabular-price text-xs text-ink-muted">{item.itemQty} pcs</p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {item.sizes.map((s) => (
                          <span
                            key={s.sizeCode}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface px-2.5 py-1 text-xs"
                          >
                            <span className="font-sans font-semibold text-ink">{s.sizeCode}</span>
                            <span className="tabular-price text-ink-muted">× {s.qty}</span>
                          </span>
                        ))}
                      </div>

                      {item.prints.length > 0 ? (
                        <ul className="mt-3 space-y-1.5">
                          {item.prints.map((print, pIdx) => (
                            <li
                              key={`${order.transactionUuid}-track-print-${idx}-${pIdx}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-line bg-surface px-3 py-2 text-xs"
                            >
                              <span>
                                <strong className="text-ink">
                                  {getLocalizedPrintPositionLabel(print.printPosition, locale)}
                                </strong>{' '}
                                <span className="text-ink-muted">({print.printSizeCode})</span>
                              </span>
                              <span className="truncate font-sans text-[11px] text-ink">
                                {print.hasDesignFile
                                  ? (print.designFileName ??
                                    pick('File desain terpasang', 'Design file attached'))
                                  : pick('Bantuan Desain Gratis', 'Free Design Help')}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2.5 text-xs text-ink-muted">
                          {pick('Polos (tanpa sablon)', 'Plain (no prints)')}
                        </p>
                      )}

                      {item.productionNotes ? (
                        <p className="mt-2.5 rounded-sm border border-line bg-surface px-3 py-2 text-xs text-ink-muted">
                          <span className="font-semibold text-ink">
                            {pick('Catatan: ', 'Notes: ')}
                          </span>
                          {item.productionNotes}
                        </p>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </section>
          </ScrollReveal>
        </div>

        {/* Kolom Kanan: Ringkasan Tagihan Obsidian, Kurir & Lacak Resi, Riwayat Status, & Pembatalan */}
        <aside className="w-full min-w-0 space-y-6 lg:col-span-5">
          {/* Kartu Ringkasan Tagihan Kontras Deep Obsidian */}
          <section className="rounded-sm border border-white/10 bg-ink p-5 text-white sm:p-6">
            <div className="border-b border-white/10 pb-4">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
                {t('order.summary.eyebrow')}
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-[#F5F3EF]">
                {t('order.summary.title')}
              </h2>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-neutral-400">
                  {t('order.summary.subtotal', { count: order.totalQty })}
                </dt>
                <dd className="tabular-price font-semibold text-[#F5F3EF]">
                  {formatRupiah(order.subtotalAmount)}
                </dd>
              </div>
              <OrderExtrasSummaryBlock extras={order.extras} extrasTotal={order.extrasTotal} />
              {order.discountAmount > 0 ? (
                <div className="flex items-center justify-between gap-2 text-emerald-400">
                  <dt>
                    {t('order.summary.discount')}
                    {order.discountNote ? ` (${order.discountNote})` : ''}
                  </dt>
                  <dd className="tabular-price font-semibold">
                    -{formatRupiah(order.discountAmount)}
                  </dd>
                </div>
              ) : null}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-neutral-400">{t('order.summary.shipping')}</dt>
                  <dd className="tabular-price font-semibold text-[#F5F3EF]">
                    {formatLocalizedShippingCostLabel(order, locale)}
                  </dd>
                </div>
                {(() => {
                  const breakdownLine = formatShippingBreakdownLine(
                    {
                      shippingMethod: order.shippingMethod,
                      fulfillmentType: order.fulfillmentType,
                      totalWeightGram: order.totalWeightGram,
                      shippingCost: order.shippingCost,
                    },
                    locale
                  );
                  return breakdownLine ? (
                    <p className="mt-1 text-right font-sans text-[11px] text-neutral-400 tabular-nums">
                      {breakdownLine}
                    </p>
                  ) : null;
                })()}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                <dt className="font-display font-semibold text-[#F5F3EF]">
                  {t('order.summary.grandTotal')}
                </dt>
                <dd className="tabular-price text-lg font-bold text-white">
                  {formatRupiah(order.grandTotal)}
                </dd>
              </div>

              <div className="flex items-baseline justify-between gap-2 border-t border-white/10 pt-3">
                <dt className="font-display font-semibold text-neutral-200">
                  {t('order.summary.remainingBalance')}
                </dt>
                <dd
                  className={`tabular-price text-2xl font-bold tracking-tight ${
                    order.remainingBalance === 0 ? 'text-emerald-400' : 'text-white'
                  }`}
                >
                  {formatRupiah(order.remainingBalance)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 space-y-1.5 rounded-sm border border-white/10 bg-obsidian-elevated px-3.5 py-2.5 text-xs text-neutral-300">
              <p>
                {pick('Estimasi produksi:', 'Estimated production lead time:')}{' '}
                <strong className="tabular-price text-white">
                  {order.estimatedLeadTime.minWorkdays}–{order.estimatedLeadTime.maxWorkdays}{' '}
                  {pick('hari kerja', 'business days')}
                </strong>
              </p>
              {order.estimatedLeadTime.estimatedCompletionMinAt &&
              order.estimatedLeadTime.estimatedCompletionMaxAt ? (
                <p className="text-[11px] text-neutral-200">
                  {pick('Perkiraan selesai produksi:', 'Estimated completion:')}{' '}
                  <strong className="tabular-price text-white">
                    {formatLocalizedWibDate(
                      order.estimatedLeadTime.estimatedCompletionMinAt,
                      locale
                    )}{' '}
                    –{' '}
                    {formatLocalizedWibDate(
                      order.estimatedLeadTime.estimatedCompletionMaxAt,
                      locale
                    )}
                  </strong>
                </p>
              ) : null}
            </div>
          </section>

          {/* Pengiriman & Lacak Resi Eksternal */}
          <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
            <div className="border-b border-line pb-4">
              <p className="eyebrow">
                {order.fulfillmentType === FULFILLMENT_TYPE.SHIP
                  ? pick('Pengiriman & Resi', 'Shipping & Tracking')
                  : pick('Pengambilan di Workshop', 'Workshop Pickup')}
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                {order.fulfillmentType === FULFILLMENT_TYPE.SHIP
                  ? pick('Tujuan & Pelacakan Kurir', 'Destination & Courier Tracking')
                  : pick('Status Pengambilan', 'Pickup Status')}
              </h2>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              {order.fulfillmentType === FULFILLMENT_TYPE.SHIP ? (
                <>
                  <p className="text-xs text-ink-muted">
                    {pick('Tujuan:', 'Destination:')}{' '}
                    <span className="font-semibold text-ink">
                      {order.addressSummaryMasked ??
                        pick('Kota tujuan belum diisi', 'Destination city not set')}
                    </span>
                  </p>

                  {order.shippingCourier ||
                  order.shippingService ||
                  order.shippingEtd ||
                  order.totalWeightGram > 0 ||
                  order.trackingReceiptNumber ? (
                    <div className="space-y-3 rounded-sm border border-line bg-parchment p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs text-ink-muted">
                            {pick('Kurir & Layanan', 'Courier & Service')}
                          </p>
                          <p className="text-sm font-semibold text-ink">
                            {order.courierInfo?.name ??
                              order.shippingCourier ??
                              pick('Kurir', 'Courier')}
                            {order.shippingService ? ` · ${order.shippingService}` : ''}
                          </p>
                          {order.shippingEtd || order.totalWeightGram > 0 ? (
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {order.shippingEtd
                                ? `${pick('Estimasi', 'ETD')}: ${order.shippingEtd}`
                                : ''}
                              {order.shippingEtd && order.totalWeightGram > 0 ? ' · ' : ''}
                              {order.totalWeightGram > 0
                                ? `${pick('Berat', 'Weight')}: ${formatWeightGram(order.totalWeightGram)}`
                                : ''}
                            </p>
                          ) : null}
                        </div>
                        {order.shippedAt ? (
                          <span className="tabular-price text-xs text-ink-muted">
                            {pick('Dikirim', 'Shipped')}{' '}
                            {formatLocalizedWibDate(order.shippedAt, locale)}
                          </span>
                        ) : null}
                      </div>

                      {order.trackingReceiptNumber ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-line bg-surface px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-[11px] text-ink-muted">
                              {pick('Nomor Resi', 'Tracking Number')}
                            </p>
                            <p className="truncate font-sans text-sm font-bold text-ink">
                              {order.trackingReceiptNumber}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void copyToClipboard(
                                  order.trackingReceiptNumber ?? '',
                                  pick('Nomor resi', 'Tracking number')
                                )
                              }
                              className="btn-secondary px-3 py-1.5 text-xs"
                            >
                              {pick('Salin Resi', 'Copy Tracking')}
                            </button>
                            {courierTrackingUrl ? (
                              <a
                                href={courierTrackingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={
                                  order.courierInfo?.name
                                    ? pick(
                                        `Buka situs resmi ${order.courierInfo.name}`,
                                        `Open official ${order.courierInfo.name} tracking`
                                      )
                                    : undefined
                                }
                                className="btn-secondary px-3 py-1.5 text-xs"
                              >
                                {pick('Lacak di Situs Kurir ↗', 'Track on Courier Site ↗')}
                              </a>
                            ) : null}
                          </div>
                        </div>
                      ) : null}

                      {!courierTrackingUrl && order.trackingReceiptNumber ? (
                        <p className="text-xs text-ink-muted">
                          {pick(
                            'Kurir ini tidak memiliki halaman cek resi statis. Gunakan nomor resi di atas pada aplikasi kurir terkait.',
                            'This courier has no static web tracking link. Use the tracking number above in the courier app.'
                          )}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="rounded-sm border border-line bg-parchment p-3.5 text-xs text-ink-muted">
                      {pick(
                        'Nomor resi dan kurir akan tampil di sini setelah pesanan masuk tahap pengiriman.',
                        'Courier and tracking number will appear here once the order enters the shipping stage.'
                      )}
                    </p>
                  )}
                </>
              ) : (
                <div className="rounded-sm border border-line bg-parchment p-3.5 text-xs text-ink-muted">
                  <p>
                    {pick(
                      'Ambil langsung di studio YNG Apparel, Batam.',
                      'Pick up directly at YNG Apparel studio, Batam.'
                    )}
                  </p>
                  {order.shippedAt ? (
                    <p className="mt-1 font-semibold text-status-ok">
                      {pick('Siap diambil sejak', 'Ready for pickup since')}{' '}
                      {formatLocalizedWibDateTime(order.shippedAt, locale)}.
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          </section>

          {/* Catatan Layanan Akun Pelanggan saat Pengiriman / Selesai */}
          {order.productionStatus === PRODUCTION_STATUS.SHIPPING ||
          order.productionStatus === PRODUCTION_STATUS.COMPLETED ? (
            <section className="space-y-3 rounded-sm border border-line bg-surface p-5 sm:p-6">
              <div className="flex items-start gap-2.5">
                <PackageCheck
                  size={18}
                  strokeWidth={1.6}
                  className="mt-0.5 shrink-0 text-crimson"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="eyebrow">
                    {pick('Akses Akun Pelanggan', 'Customer Account Access')}
                  </p>
                  <h2 className="font-display text-base font-semibold text-ink">
                    {pick(
                      'Konfirmasi Terima & Ulasan Produk',
                      'Confirm Delivery & Verified Reviews'
                    )}
                  </h2>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-ink-muted">
                {pick(
                  'Demi keamanan akun pembeli terverifikasi, tombol konfirmasi "Pesanan Diterima" dan fitur "Tulis Ulasan Terverifikasi" tersedia melalui akun pelanggan pada halaman Pesanan Saya.',
                  'To protect verified buyers, the "Order Received" confirmation button and "Write Verified Review" feature are available inside your customer account under My Orders.'
                )}
              </p>
              <Link
                to={isAuthenticated ? `/pesanan/${order.transactionUuid}` : '/login'}
                state={isAuthenticated ? undefined : { from: `/pesanan/${order.transactionUuid}` }}
                className="btn-primary w-full text-xs"
              >
                {isAuthenticated
                  ? pick('Buka Detail Pesanan Saya →', 'Open My Order Detail →')
                  : pick('Masuk untuk Konfirmasi / Ulas →', 'Sign In to Confirm / Review →')}
              </Link>
            </section>
          ) : null}

          {/* Riwayat Status */}
          <OrderStatusTimeline
            entries={order.statusHistory}
            fulfillmentType={order.fulfillmentType}
            eyebrow={pick('Linimasa', 'Timeline')}
            title={pick('Riwayat Status Produksi', 'Production Status History')}
          />

          <OrderCancellationSection
            orderCode={order.orderCode}
            productionStatus={order.productionStatus}
            cancellationEligibility={order.cancellationEligibility}
            cancellationInfo={order.cancellationInfo}
            cancelRequest={order.cancelRequest}
            payments={order.payments}
            adminWhatsapp={adminWhatsapp}
            isSubmitting={cancelMutation.isPending}
            onSubmitCancel={async (payload) => {
              await cancelMutation.mutateAsync(payload);
            }}
          />
        </aside>
      </div>

      {/* Lightbox Foto QC */}
      <Modal
        open={activeLightboxPhoto !== null}
        onClose={() => setLightboxIndex(null)}
        title={
          lightboxIndex !== null
            ? pick(
                `Foto Quality Control #${lightboxIndex + 1}`,
                `Quality Control Photo #${lightboxIndex + 1}`
              )
            : pick('Foto QC', 'QC Photo')
        }
        description={
          activeLightboxPhoto
            ? `${pick('Diunggah', 'Uploaded')} ${formatLocalizedWibDateTime(activeLightboxPhoto.createdAt, locale)}`
            : undefined
        }
        size="lg"
      >
        {activeLightboxPhoto ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-sm border border-line bg-stone">
              <img
                src={activeLightboxPhoto.photoUrl}
                alt={pick(
                  `Foto QC #${(lightboxIndex ?? 0) + 1}`,
                  `QC Photo #${(lightboxIndex ?? 0) + 1}`
                )}
                className="max-h-[65vh] w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {order.qcPhotos.length > 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex((prev) =>
                          prev === null
                            ? 0
                            : (prev - 1 + order.qcPhotos.length) % order.qcPhotos.length
                        )
                      }
                      className="btn-secondary px-4 py-2 text-xs"
                    >
                      {pick('← Sebelumnya', '← Previous')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex((prev) =>
                          prev === null ? 0 : (prev + 1) % order.qcPhotos.length
                        )
                      }
                      className="btn-secondary px-4 py-2 text-xs"
                    >
                      {pick('Berikutnya →', 'Next →')}
                    </button>
                  </>
                ) : null}
              </div>

              <a
                href={activeLightboxPhoto.photoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary px-4 py-2 text-xs"
              >
                {pick('Buka Ukuran Penuh ↗', 'Open Full Size ↗')}
              </a>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
