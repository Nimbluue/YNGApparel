import {
  CANCEL_REQUEST_STATUS,
  COURIERS,
  DESIGN_STATUS,
  FULFILLMENT_LABELS,
  FULFILLMENT_TYPE,
  PRODUCTION_STATUS,
  RECEIVED_BY_ROLE,
  REFUND_STATUS,
  SHIPPING_METHOD,
  TRACKING_RECEIPT_REGEX,
  getPaymentSchemeLabel,
  type AdminOrderDetailDto,
  type CourierCode,
  type DesignStatus,
  type FulfillmentType,
  type ProductionStatus,
} from '@yng/shared';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Copy, ExternalLink, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';
import { useToast } from '../ui/toastContext';
import {
  cancelAdminOrder,
  completeAdminOrderRefund,
  rejectAdminOrderCancelRequest,
  reviewAdminOrderDesign,
  transitionAdminOrderStatus,
  updateAdminOrderAddress,
  updateAdminOrderDiscount,
  updateAdminOrderNotes,
  updateAdminOrderShipment,
  updateAdminOrderShippingCost,
  uploadAdminOrderRefundProof,
} from '../../services/adminOrderService';
import { formatWibDateTime } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';
import { formatRupiah } from '../../utils/formatRupiah';
import { openWaLink } from '../../utils/whatsapp';
import {
  buildAdminWaTemplates,
  getTotalVerifiedPaid,
  getValidNextStatuses,
} from './adminOrderHelpers';

interface AdminOrderActionPanelsProps {
  order: AdminOrderDetailDto;
  onUpdated: (updated: AdminOrderDetailDto) => Promise<void>;
}

const DEFAULT_COURIER: CourierCode = 'JNE';

function resolveInitialCourier(courier: string | null): CourierCode {
  if (!courier) return DEFAULT_COURIER;
  const matched = COURIERS.find((item) => item.code === courier);
  return matched ? matched.code : DEFAULT_COURIER;
}

export function AdminOrderActionPanels({ order, onUpdated }: AdminOrderActionPanelsProps) {
  const { toast } = useToast();

  const isTerminal =
    order.productionStatus === PRODUCTION_STATUS.COMPLETED ||
    order.productionStatus === PRODUCTION_STATUS.CANCELLED;

  const validNextStatuses = useMemo(() => getValidNextStatuses(order), [order]);
  const [selectedNextStatus, setSelectedNextStatus] = useState<ProductionStatus | ''>(
    validNextStatuses[0]?.toStatus ?? ''
  );
  const [statusNotes, setStatusNotes] = useState('');
  const [overrideNotes, setOverrideNotes] = useState('');

  const effectiveNextOption =
    validNextStatuses.find((opt) => opt.toStatus === selectedNextStatus) ??
    validNextStatuses[0] ??
    null;

  // Review desain
  const [designReviewNotes, setDesignReviewNotes] = useState(order.designReviewNotes ?? '');

  // Ongkir & Resi
  const [shippingCostInput, setShippingCostInput] = useState(String(order.shippingCost));
  const [shippingCostNotes, setShippingCostNotes] = useState('');
  const [shippingCourier, setShippingCourier] = useState<CourierCode>(
    resolveInitialCourier(order.shippingCourier)
  );
  const [shippingService, setShippingService] = useState(order.shippingService ?? '');
  const [trackingReceiptNumber, setTrackingReceiptNumber] = useState(
    order.trackingReceiptNumber ?? ''
  );

  // Diskon, alamat & catatan
  const [discountAmountInput, setDiscountAmountInput] = useState(String(order.discountAmount));
  const [discountNote, setDiscountNote] = useState(order.discountNote ?? '');
  const [adminNotes, setAdminNotes] = useState(order.adminNotes ?? '');
  const [estimatedFinishDate, setEstimatedFinishDate] = useState(
    order.estimatedFinishDate ? order.estimatedFinishDate.slice(0, 10) : ''
  );

  const [editFulfillmentType, setEditFulfillmentType] = useState<FulfillmentType>(
    order.fulfillmentType
  );
  const [editCustomerName, setEditCustomerName] = useState(order.customerName);
  const [editCustomerWhatsapp, setEditCustomerWhatsapp] = useState(order.customerWhatsapp);
  const [editProvinceName, setEditProvinceName] = useState(order.provinceName ?? '');
  const [editCityName, setEditCityName] = useState(order.cityName ?? '');
  const [editDistrictName, setEditDistrictName] = useState(order.districtName ?? '');
  const [editPostalCode, setEditPostalCode] = useState(order.postalCode ?? '');
  const [editFullAddress, setEditFullAddress] = useState(order.fullAddress ?? '');

  // Modal pembatalan + refund & penolakan pengajuan batal
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [refundAmountInput, setRefundAmountInput] = useState('0');
  const [cancelFormError, setCancelFormError] = useState<string | null>(null);

  const [rejectCancelModalOpen, setRejectCancelModalOpen] = useState(false);
  const [rejectCancelNote, setRejectCancelNote] = useState('');
  const [rejectCancelFormError, setRejectCancelFormError] = useState<string | null>(null);

  // Penyelesaian refund dokumentasi transfer
  const [refundReferenceInput, setRefundReferenceInput] = useState('');
  const [refundAdminNoteInput, setRefundAdminNoteInput] = useState('');
  const refundProofInputRef = useRef<HTMLInputElement | null>(null);

  const totalVerifiedPaid = useMemo(() => getTotalVerifiedPaid(order), [order]);
  const isPickup =
    order.fulfillmentType === FULFILLMENT_TYPE.PICKUP ||
    order.shippingMethod === SHIPPING_METHOD.PICKUP;
  const isPaidInFull = totalVerifiedPaid > 0 && order.remainingBalance <= 0;
  const isDesignApproved = order.designStatus === DESIGN_STATUS.APPROVED;
  const isShippingFeeLocked =
    isPaidInFull || order.productionStatus === PRODUCTION_STATUS.SHIPPING || isTerminal;
  const canEditShippingFee = !isPickup && !isShippingFeeLocked;
  const showDesignReviewForm =
    !isTerminal && !isDesignApproved && order.productionStatus === PRODUCTION_STATUS.NEW_ORDER;
  const isReadyToShipStage =
    order.productionStatus === PRODUCTION_STATUS.PRESSING_QC ||
    order.productionStatus === PRODUCTION_STATUS.AWAITING_SETTLEMENT ||
    order.productionStatus === PRODUCTION_STATUS.SHIPPING;
  const showShipmentForm = !isPickup && isReadyToShipStage;
  const showReadOnlyShipment = !isPickup && isTerminal;
  const showLogisticsSection = isPickup
    ? isReadyToShipStage || isTerminal
    : canEditShippingFee || showShipmentForm || showReadOnlyShipment;
  const canEditDiscount =
    !isTerminal &&
    order.productionStatus === PRODUCTION_STATUS.NEW_ORDER &&
    totalVerifiedPaid === 0;
  const canCancelOrder =
    (order.productionStatus === PRODUCTION_STATUS.NEW_ORDER ||
      order.productionStatus === PRODUCTION_STATUS.PRINT_QUEUE) &&
    order.cancelRequest.refundStatus !== REFUND_STATUS.PENDING_TRANSFER;
  const showReadinessSummary =
    isPaidInFull ||
    isDesignApproved ||
    (!isPickup && isShippingFeeLocked) ||
    isPickup ||
    order.qcPhotos.length > 0 ||
    (!isPickup && Boolean(order.trackingReceiptNumber));
  const waTemplates = useMemo(
    () =>
      buildAdminWaTemplates(
        order,
        typeof window !== 'undefined' ? window.location.origin : 'https://yngapparel.id'
      ),
    [order]
  );

  async function handleMutationSuccess(updated: AdminOrderDetailDto, successMessage: string) {
    await onUpdated(updated);
    toast(successMessage, 'ok');
  }

  function handleMutationError(err: unknown, fallback: string) {
    const parsed = extractApiError(err, fallback);
    toast(parsed.message, 'err', { details: parsed.details });
  }

  const transitionMutation = useMutation({
    mutationFn: (input: { toStatus: ProductionStatus; notes: string | null }) =>
      transitionAdminOrderStatus(order.transactionUuid, input),
    onSuccess: (updated) =>
      void handleMutationSuccess(updated, 'Status produksi pesanan berhasil diperbarui.'),
    onError: (err) => handleMutationError(err, 'Gagal mengubah status produksi pesanan.'),
  });

  const designMutation = useMutation({
    mutationFn: (input: { designStatus: DesignStatus; designReviewNotes: string | null }) =>
      reviewAdminOrderDesign(order.transactionUuid, input),
    onSuccess: (updated) =>
      void handleMutationSuccess(updated, 'Status review desain berhasil disimpan.'),
    onError: (err) => handleMutationError(err, 'Gagal menyimpan status review desain.'),
  });

  const shippingCostMutation = useMutation({
    mutationFn: (input: { shippingCost: number; notes: string | null }) =>
      updateAdminOrderShippingCost(order.transactionUuid, input),
    onSuccess: (updated) =>
      void handleMutationSuccess(updated, 'Ongkos kirim pesanan berhasil diperbarui.'),
    onError: (err) => handleMutationError(err, 'Gagal memperbarui ongkos kirim.'),
  });

  const shipmentMutation = useMutation({
    mutationFn: (input: {
      shippingCourier: CourierCode;
      shippingService: string | null;
      trackingReceiptNumber: string;
    }) => updateAdminOrderShipment(order.transactionUuid, input),
    onSuccess: (updated) =>
      void handleMutationSuccess(updated, 'Kurir dan nomor resi berhasil disimpan.'),
    onError: (err) => handleMutationError(err, 'Gagal menyimpan kurir dan nomor resi.'),
  });

  const discountMutation = useMutation({
    mutationFn: (input: { discountAmount: number; discountNote: string | null }) =>
      updateAdminOrderDiscount(order.transactionUuid, input),
    onSuccess: (updated) =>
      void handleMutationSuccess(updated, 'Diskon pesanan berhasil diperbarui.'),
    onError: (err) => handleMutationError(err, 'Gagal memperbarui diskon pesanan.'),
  });

  const notesMutation = useMutation({
    mutationFn: (input: { adminNotes: string | null; estimatedFinishDate: string | null }) =>
      updateAdminOrderNotes(order.transactionUuid, input),
    onSuccess: (updated) =>
      void handleMutationSuccess(updated, 'Catatan admin dan estimasi selesai disimpan.'),
    onError: (err) => handleMutationError(err, 'Gagal menyimpan catatan admin.'),
  });

  const addressMutation = useMutation({
    mutationFn: (payload: Parameters<typeof updateAdminOrderAddress>[1]) =>
      updateAdminOrderAddress(order.transactionUuid, payload),
    onSuccess: (updated) =>
      void handleMutationSuccess(updated, 'Data penerima & alamat berhasil diperbarui.'),
    onError: (err) => handleMutationError(err, 'Gagal memperbarui alamat pesanan.'),
  });

  const cancelMutation = useMutation({
    mutationFn: (input: { reason: string; refundedAmount?: number }) =>
      cancelAdminOrder(order.transactionUuid, input),
    onSuccess: async (updated) => {
      setCancelModalOpen(false);
      setCancelFormError(null);
      await handleMutationSuccess(updated, 'Pesanan telah dibatalkan.');
    },
    onError: (err) => {
      const parsed = extractApiError(err, 'Gagal membatalkan pesanan.');
      setCancelFormError(parsed.message);
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  const rejectCancelMutation = useMutation({
    mutationFn: (adminNote: string) =>
      rejectAdminOrderCancelRequest(order.transactionUuid, { adminNote }),
    onSuccess: async (updated) => {
      setRejectCancelModalOpen(false);
      setRejectCancelNote('');
      setRejectCancelFormError(null);
      await handleMutationSuccess(updated, 'Pengajuan pembatalan pelanggan ditolak.');
    },
    onError: (err) => {
      const parsed = extractApiError(err, 'Gagal menolak pengajuan pembatalan.');
      setRejectCancelFormError(parsed.message);
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  const uploadRefundProofMutation = useMutation({
    mutationFn: (file: File) => uploadAdminOrderRefundProof(order.transactionUuid, file),
    onSuccess: async (updated) => {
      if (refundProofInputRef.current) {
        refundProofInputRef.current.value = '';
      }
      await handleMutationSuccess(updated, 'Bukti transfer refund berhasil diunggah.');
    },
    onError: (err) => {
      if (refundProofInputRef.current) {
        refundProofInputRef.current.value = '';
      }
      handleMutationError(err, 'Gagal mengunggah bukti transfer refund.');
    },
  });

  const completeRefundMutation = useMutation({
    mutationFn: () =>
      completeAdminOrderRefund(order.transactionUuid, {
        refundReference: refundReferenceInput.trim() || null,
        adminNote: refundAdminNoteInput.trim() || null,
      }),
    onSuccess: async (updated) => {
      setRefundReferenceInput('');
      setRefundAdminNoteInput('');
      await handleMutationSuccess(updated, 'Pesanan dibatalkan dan refund ditandai selesai.');
    },
    onError: (err) => handleMutationError(err, 'Gagal menyelesaikan pengajuan batal & refund.'),
  });

  function handleTransitionSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!effectiveNextOption || !effectiveNextOption.enabled) return;
    transitionMutation.mutate({
      toStatus: effectiveNextOption.toStatus,
      notes: statusNotes.trim() || null,
    });
  }

  function handleReviewDesign(targetStatus: DesignStatus) {
    const trimmedNotes = designReviewNotes.trim();
    if (targetStatus === DESIGN_STATUS.NEED_REVISION && trimmedNotes.length < 3) {
      toast('Catatan revisi desain wajib diisi minimal 3 karakter saat meminta revisi.', 'err');
      return;
    }
    designMutation.mutate({
      designStatus: targetStatus,
      designReviewNotes: trimmedNotes || null,
    });
  }

  function handleShippingCostSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsedCost = Number(shippingCostInput);
    if (!Number.isInteger(parsedCost) || parsedCost < 0) {
      toast('Ongkos kirim harus berupa bilangan bulat rupiah minimal 0.', 'err');
      return;
    }
    shippingCostMutation.mutate({
      shippingCost: parsedCost,
      notes: shippingCostNotes.trim() || null,
    });
  }

  function handleShipmentSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedReceipt = trackingReceiptNumber.trim();
    if (!TRACKING_RECEIPT_REGEX.test(trimmedReceipt)) {
      toast('Nomor resi harus 4–40 karakter alfanumerik atau tanda hubung (-).', 'err');
      return;
    }
    shipmentMutation.mutate({
      shippingCourier,
      shippingService: shippingService.trim() || null,
      trackingReceiptNumber: trimmedReceipt,
    });
  }

  function handleDiscountSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsedDiscount = Number(discountAmountInput);
    if (!Number.isInteger(parsedDiscount) || parsedDiscount < 0) {
      toast('Nominal diskon harus berupa bilangan bulat rupiah minimal 0.', 'err');
      return;
    }
    discountMutation.mutate({
      discountAmount: parsedDiscount,
      discountNote: discountNote.trim() || null,
    });
  }

  function handleNotesSubmit(event: React.FormEvent) {
    event.preventDefault();
    notesMutation.mutate({
      adminNotes: adminNotes.trim() || null,
      estimatedFinishDate: estimatedFinishDate.trim() || null,
    });
  }

  function handleAddressSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedPostal = editPostalCode.trim();
    if (trimmedPostal && !/^[0-9]{5}$/.test(trimmedPostal)) {
      toast('Kode pos harus terdiri dari 5 digit angka.', 'err');
      return;
    }

    addressMutation.mutate({
      fulfillmentType: editFulfillmentType,
      customerName: editCustomerName.trim(),
      customerWhatsapp: editCustomerWhatsapp.trim(),
      provinceName: editProvinceName.trim() || null,
      cityName: editCityName.trim() || null,
      districtName: editDistrictName.trim() || null,
      postalCode: trimmedPostal || null,
      fullAddress: editFullAddress.trim() || null,
    });
  }

  function handleOpenCancelModal(prefillReason = '') {
    setCancelReason(prefillReason);
    setRefundAmountInput(String(totalVerifiedPaid));
    setCancelFormError(null);
    setCancelModalOpen(true);
  }

  function handleOpenRejectCancelModal() {
    setRejectCancelNote('');
    setRejectCancelFormError(null);
    setRejectCancelModalOpen(true);
  }

  function handleConfirmRejectCancel() {
    const trimmed = rejectCancelNote.trim();
    if (trimmed.length < 5) {
      setRejectCancelFormError('Alasan penolakan wajib diisi minimal 5 karakter.');
      return;
    }
    setRejectCancelFormError(null);
    rejectCancelMutation.mutate(trimmed);
  }

  async function handleCopyRefundInfo(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Informasi rekening refund disalin.', 'ok');
    } catch {
      toast('Gagal menyalin ke clipboard browser.', 'err');
    }
  }

  function handleConfirmCancel() {
    const trimmedReason = cancelReason.trim();
    if (trimmedReason.length < 3) {
      setCancelFormError('Alasan pembatalan wajib diisi minimal 3 karakter.');
      return;
    }
    const parsedRefund = Number(refundAmountInput);
    if (!Number.isInteger(parsedRefund) || parsedRefund < 0) {
      setCancelFormError('Nominal refund harus berupa bilangan bulat rupiah minimal 0.');
      return;
    }
    if (parsedRefund > totalVerifiedPaid) {
      setCancelFormError(
        `Nominal refund tidak boleh melebihi total pembayaran terverifikasi (${formatRupiah(totalVerifiedPaid)}).`
      );
      return;
    }
    setCancelFormError(null);
    cancelMutation.mutate({
      reason: trimmedReason,
      refundedAmount: parsedRefund,
    });
  }

  async function handleCopyWaText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Teks pesan WhatsApp disalin.', 'ok');
    } catch {
      toast('Gagal menyalin ke clipboard browser.', 'err');
    }
  }

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Ringkasan Status Kesiapan Kompak */}
      {showReadinessSummary ? (
        <section className="rounded-sm border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
          <p className="eyebrow">Ringkasan Kesiapan</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {isPaidInFull ? (
              <span className="inline-flex items-center gap-1 rounded-sm border border-[#059669]/30 bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#047857]">
                ✓ Pembayaran Lunas
              </span>
            ) : null}
            {isDesignApproved ? (
              <span className="inline-flex items-center gap-1 rounded-sm border border-[#059669]/30 bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#047857]">
                ✓ Desain Disetujui
              </span>
            ) : null}
            {!isPickup && isShippingFeeLocked ? (
              <span className="inline-flex items-center gap-1 rounded-sm border border-line-strong bg-parchment px-2.5 py-1 font-mono text-xs font-semibold text-ink tabular-nums">
                ✓ Ongkir Terkunci {formatRupiah(order.shippingCost)}
                {isPaidInFull ? ' (Lunas)' : ''}
              </span>
            ) : null}
            {isPickup ? (
              <span className="inline-flex items-center gap-1 rounded-sm border border-line-strong bg-parchment px-2.5 py-1 text-xs font-semibold text-ink">
                ✓ Ambil di Workshop (Rp 0)
              </span>
            ) : null}
            {order.qcPhotos.length > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-sm border border-[#059669]/30 bg-[#ECFDF5] px-2.5 py-1 font-mono text-xs font-semibold text-[#047857] tabular-nums">
                ✓ Foto QC ({order.qcPhotos.length})
              </span>
            ) : null}
            {!isPickup && order.trackingReceiptNumber ? (
              <span className="inline-flex items-center gap-1 rounded-sm border border-line-strong bg-parchment px-2.5 py-1 font-mono text-xs font-semibold text-ink tabular-nums">
                ✓ Resi: {order.trackingReceiptNumber}
              </span>
            ) : null}
          </div>
          {isDesignApproved && order.designReviewNotes ? (
            <p className="mt-2.5 rounded-sm border border-line bg-parchment/70 px-3 py-2 text-xs text-muted">
              <span className="font-semibold text-ink">Catatan Desain:</span>{' '}
              {order.designReviewNotes}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* 0. Panel Arsip / Prioritas Pengajuan Pembatalan & Refund */}
      {order.cancelRequest.refundRequired &&
      order.cancelRequest.refundStatus === REFUND_STATUS.REFUNDED ? (
        <section className="space-y-4 rounded-sm border border-[#059669]/40 bg-[#ECFDF5]/80 p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              size={18}
              strokeWidth={1.75}
              className="mt-0.5 shrink-0 text-[#047857]"
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-1">
              <p className="eyebrow text-[#047857]">Arsip Refund Selesai</p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Dana Refund Telah Ditransfer
              </h2>
              {order.cancelRequest.refundedAt ? (
                <p className="tabular-price text-xs text-muted">
                  Selesai: {formatWibDateTime(order.cancelRequest.refundedAt)}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2.5 rounded-sm border border-[#059669]/25 bg-surface p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Nominal Ditransfer
              </span>
              <span className="tabular-price font-mono text-sm font-bold text-[#047857]">
                {formatRupiah(order.cancelRequest.refundAmount)}
              </span>
            </div>

            {order.cancelRequest.refundBankName ||
            order.cancelRequest.refundAccountNumber ||
            order.cancelRequest.refundAccountHolder ? (
              <div className="border-t border-line pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Rekening Tujuan Pelanggan
                </p>
                <p className="mt-0.5 font-mono text-xs font-semibold text-ink">
                  {[
                    order.cancelRequest.refundBankName,
                    order.cancelRequest.refundAccountNumber,
                    order.cancelRequest.refundAccountHolder
                      ? `a.n. ${order.cancelRequest.refundAccountHolder}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            ) : null}

            {order.cancelRequest.refundReference ? (
              <div className="border-t border-line pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Nomor Referensi Transfer
                </p>
                <p className="mt-0.5 font-mono text-xs font-semibold text-ink">
                  {order.cancelRequest.refundReference}
                </p>
              </div>
            ) : null}

            {order.cancelRequest.refundProofUrl ? (
              <div className="space-y-2 border-t border-line pt-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Bukti Transfer Refund
                </p>
                <a
                  href={order.cancelRequest.refundProofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block overflow-hidden rounded-sm border border-line bg-parchment transition-opacity hover:opacity-90"
                >
                  <img
                    src={order.cancelRequest.refundProofUrl}
                    alt="Bukti Transfer Refund"
                    loading="lazy"
                    className="max-h-48 w-full object-contain"
                  />
                </a>
                <a
                  href={order.cancelRequest.refundProofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857] underline underline-offset-4 hover:text-[#065F46]"
                >
                  <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
                  <span>Buka Bukti Transfer</span>
                </a>
              </div>
            ) : null}
          </div>
        </section>
      ) : order.cancelRequest.status === CANCEL_REQUEST_STATUS.PENDING &&
        !isTerminal &&
        order.cancelRequest.refundRequired &&
        order.cancelRequest.refundStatus === REFUND_STATUS.PENDING_TRANSFER ? (
        <section className="space-y-4 rounded-sm border border-[#D97706]/50 bg-[#FEF3C7]/70 p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
          <div className="space-y-1">
            <p className="eyebrow text-[#B45309]">Tindakan Prioritas · Refund Wajib</p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Pengajuan Batal &amp; Transfer Refund
            </h2>
            {order.cancelRequest.requestedAt ? (
              <p className="tabular-price text-xs text-muted">
                Diajukan: {formatWibDateTime(order.cancelRequest.requestedAt)}
              </p>
            ) : null}
          </div>

          <div className="space-y-3 rounded-sm border border-[#D97706]/30 bg-surface p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-sm border border-[#D97706]/30 bg-[#FEF3C7]/50 px-3 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#92400E]">
                Nominal Wajib Ditransfer
              </span>
              <span className="tabular-price font-mono text-sm font-bold text-ink">
                {formatRupiah(order.cancelRequest.refundAmount)}
              </span>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Alasan Pelanggan
              </p>
              <p className="mt-0.5 font-medium leading-relaxed text-ink">
                {order.cancelRequest.reason || '—'}
              </p>
            </div>

            <div className="space-y-1.5 border-t border-line pt-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Rekening Tujuan Pembeli
              </p>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold text-ink">
                    {order.cancelRequest.refundBankName || '—'}
                  </p>
                  <p className="break-all font-mono text-xs font-bold text-ink">
                    {order.cancelRequest.refundAccountNumber || '—'}
                  </p>
                  <p className="text-xs text-muted">
                    a.n. {order.cancelRequest.refundAccountHolder || '—'}
                  </p>
                </div>
                {order.cancelRequest.refundAccountNumber ? (
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyRefundInfo(order.cancelRequest.refundAccountNumber ?? '')
                    }
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-sm border border-line-strong bg-parchment px-2.5 text-[11px] font-semibold text-ink transition-colors hover:border-ink"
                  >
                    <Copy size={12} strokeWidth={1.5} aria-hidden="true" />
                    <span>Salin Rekening</span>
                  </button>
                ) : null}
              </div>
            </div>

            <div className="space-y-2 border-t border-line pt-2.5">
              <label
                htmlFor="admin-refund-proof-upload"
                className="block text-[11px] font-semibold uppercase tracking-wide text-muted"
              >
                Upload Foto Bukti Transfer Refund
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={refundProofInputRef}
                  id="admin-refund-proof-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploadRefundProofMutation.isPending || completeRefundMutation.isPending}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      uploadRefundProofMutation.mutate(file);
                    }
                  }}
                  className="block w-full text-xs text-muted file:mr-3 file:rounded-sm file:border file:border-line-strong file:bg-parchment file:px-3 file:py-1.5 file:font-display file:text-[11px] file:font-semibold file:text-ink hover:file:border-ink"
                />
                {uploadRefundProofMutation.isPending ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
                    <Upload size={12} strokeWidth={1.5} aria-hidden="true" />
                    Mengunggah bukti transfer...
                  </span>
                ) : null}
              </div>

              {order.cancelRequest.hasRefundProof && order.cancelRequest.refundProofUrl ? (
                <div className="space-y-1.5 rounded-sm border border-[#059669]/30 bg-[#ECFDF5]/60 p-2.5">
                  <p className="text-[11px] font-semibold text-[#047857]">
                    Bukti transfer refund sudah terunggah — siap diselesaikan.
                  </p>
                  <a
                    href={order.cancelRequest.refundProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block overflow-hidden rounded-sm border border-line bg-white"
                  >
                    <img
                      src={order.cancelRequest.refundProofUrl}
                      alt="Pratinjau Bukti Transfer Refund"
                      loading="lazy"
                      className="max-h-40 w-full object-contain"
                    />
                  </a>
                </div>
              ) : (
                <p className="text-[11px] text-[#B45309]">
                  Unggah foto bukti transfer terlebih dahulu untuk mengaktifkan tombol penyelesaian.
                </p>
              )}
            </div>

            <div className="space-y-2.5 border-t border-line pt-2.5">
              <Input
                label="Nomor Referensi Transfer (Opsional)"
                placeholder="Contoh: TRF-20261207-001"
                maxLength={120}
                value={refundReferenceInput}
                onChange={(event) => setRefundReferenceInput(event.target.value)}
              />
              <Textarea
                label="Catatan Penyelesaian Admin (Opsional)"
                placeholder="Catatan internal atau pesan tambahan untuk pelanggan"
                rows={2}
                maxLength={500}
                value={refundAdminNoteInput}
                onChange={(event) => setRefundAdminNoteInput(event.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!order.cancelRequest.hasRefundProof || uploadRefundProofMutation.isPending}
              loading={completeRefundMutation.isPending}
              onClick={() => completeRefundMutation.mutate()}
            >
              Selesaikan Batal &amp; Refund
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={
                order.cancelRequest.hasRefundProof ||
                completeRefundMutation.isPending ||
                uploadRefundProofMutation.isPending
              }
              onClick={handleOpenRejectCancelModal}
            >
              Tolak Pengajuan Batal
            </Button>
          </div>
        </section>
      ) : order.cancelRequest.status === CANCEL_REQUEST_STATUS.PENDING && !isTerminal ? (
        <section className="space-y-4 rounded-sm border border-[#D97706]/40 bg-[#FEF3C7]/60 p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
          <div className="space-y-1">
            <p className="eyebrow text-[#B45309]">Tindakan Prioritas</p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Pengajuan Pembatalan Pelanggan
            </h2>
            {order.cancelRequest.requestedAt ? (
              <p className="tabular-price text-xs text-muted">
                Diajukan: {formatWibDateTime(order.cancelRequest.requestedAt)}
              </p>
            ) : null}
          </div>

          <div className="space-y-2.5 rounded-sm border border-[#D97706]/30 bg-surface p-3.5 text-xs">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Alasan Pelanggan
              </p>
              <p className="mt-0.5 font-medium leading-relaxed text-ink">
                {order.cancelRequest.reason || '—'}
              </p>
            </div>

            {order.cancelRequest.refundInfo ? (
              <div className="border-t border-line pt-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Info Rekening / E-Wallet Refund
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="min-w-0 break-all font-mono text-xs font-semibold text-ink">
                    {order.cancelRequest.refundInfo}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyRefundInfo(order.cancelRequest.refundInfo ?? '')}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-sm border border-line-strong bg-parchment px-2.5 text-[11px] font-semibold text-ink transition-colors hover:border-ink"
                  >
                    <Copy size={12} strokeWidth={1.5} aria-hidden="true" />
                    <span>Salin</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => handleOpenCancelModal(order.cancelRequest.reason ?? '')}
            >
              Setujui &amp; Proses Batal
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleOpenRejectCancelModal}
            >
              Tolak Pengajuan
            </Button>
          </div>
        </section>
      ) : null}

      {/* 1. Panel Transisi Status Produksi */}
      <section className="rounded-sm border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
        <p className="eyebrow">Alur Produksi</p>
        <h2 className="mt-1 font-display text-lg font-semibold text-ink">
          Pindahkan Tahap Produksi
        </h2>

        {order.productionStatus === PRODUCTION_STATUS.SHIPPING ? (
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5 rounded-sm border border-line bg-parchment/80 p-3.5 text-xs leading-relaxed text-muted">
              <p className="font-semibold text-ink">Menunggu Konfirmasi Penerimaan Pelanggan</p>
              <p>
                Pelanggan dapat menekan tombol{' '}
                <span className="font-semibold text-ink">Pesanan Diterima</span> dari detail pesanan
                akun mereka.
                {order.autoCompleteAt ? (
                  <>
                    {' '}
                    Otomatis selesai oleh sistem pada{' '}
                    <span className="tabular-price font-semibold text-ink">
                      {formatWibDateTime(order.autoCompleteAt)}
                    </span>
                    .
                  </>
                ) : null}
              </p>
            </div>

            <details className="rounded-sm border border-[#D97706]/40 bg-[#FEF3C7]/50 p-3.5">
              <summary className="cursor-pointer font-display text-xs font-bold text-[#92400E]">
                Override Selesai Darurat (Admin)
              </summary>
              <div className="mt-3 space-y-3 border-t border-[#D97706]/25 pt-3">
                <p className="text-[11px] leading-relaxed text-[#92400E]">
                  Gunakan hanya bila pelanggan mengonfirmasi barang sudah diterima via WhatsApp/chat
                  atau terdapat kendala teknis pada tombol konfirmasi user.
                </p>
                {order.remainingBalance > 0 ? (
                  <p className="rounded-sm border border-[#DC2626]/30 bg-[#FEE2E2]/70 px-2.5 py-2 text-[11px] font-semibold text-[#B91C1C]">
                    Tidak dapat override selesai selama sisa tagihan belum lunas (
                    {formatRupiah(order.remainingBalance)}).
                  </p>
                ) : null}
                <Textarea
                  label="Catatan Audit Override (Wajib min. 10 karakter)"
                  placeholder="Contoh: Pelanggan mengonfirmasi paket diterima utuh melalui WhatsApp pada tanggal..."
                  rows={3}
                  value={overrideNotes}
                  onChange={(event) => setOverrideNotes(event.target.value)}
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                  <span>Minimal 10 karakter audit.</span>
                  <span className="font-mono tabular-nums">
                    {overrideNotes.trim().length}/10 min
                  </span>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={
                    order.remainingBalance > 0 ||
                    overrideNotes.trim().length < 10 ||
                    transitionMutation.isPending
                  }
                  loading={transitionMutation.isPending}
                  onClick={() => {
                    const trimmed = overrideNotes.trim();
                    if (trimmed.length < 10) return;
                    transitionMutation.mutate(
                      { toStatus: PRODUCTION_STATUS.COMPLETED, notes: trimmed },
                      {
                        onSuccess: () => {
                          setOverrideNotes('');
                        },
                      }
                    );
                  }}
                >
                  Override Selesai Darurat (Admin)
                </Button>
              </div>
            </details>
          </div>
        ) : validNextStatuses.length === 0 ? (
          <div className="mt-3 space-y-3">
            <p className="rounded-sm border border-line bg-parchment/70 p-3 text-xs leading-relaxed text-muted">
              Pesanan sudah berada pada status akhir ({order.productionStatus}) sehingga tidak ada
              transisi tahap lanjutan.
            </p>
            {order.productionStatus === PRODUCTION_STATUS.COMPLETED &&
            (order.receivedAt || order.receivedByRole || order.deliveryProofUrl) ? (
              <div className="space-y-2 rounded-sm border border-line bg-parchment/80 p-3.5 text-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Bukti &amp; Status Penerimaan
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {order.receivedByRole === RECEIVED_BY_ROLE.USER
                      ? 'Dikonfirmasi Pelanggan'
                      : order.receivedByRole === RECEIVED_BY_ROLE.ADMIN
                        ? 'Override Darurat Admin'
                        : order.receivedByRole === RECEIVED_BY_ROLE.SYSTEM
                          ? 'Otomatis Sistem (7 Hari)'
                          : 'Selesai'}
                  </span>
                  {order.receivedAt ? (
                    <span className="tabular-price text-muted">
                      {formatWibDateTime(order.receivedAt)}
                    </span>
                  ) : null}
                </div>
                {order.deliveryNote ? <p className="text-muted">“{order.deliveryNote}”</p> : null}
                {order.deliveryProofUrl ? (
                  <div className="space-y-1.5 pt-1">
                    <a
                      href={order.deliveryProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-sm border border-line bg-surface"
                    >
                      <img
                        src={order.deliveryProofUrl}
                        alt="Bukti Penerimaan Pelanggan"
                        loading="lazy"
                        className="max-h-44 w-full object-contain"
                      />
                    </a>
                    <a
                      href={order.deliveryProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink underline underline-offset-4"
                    >
                      <ExternalLink size={12} />
                      <span>Buka Foto Bukti Penerimaan</span>
                    </a>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <form onSubmit={handleTransitionSubmit} className="mt-4 space-y-4">
            <div className="space-y-2">
              {validNextStatuses.map((option) => {
                const isSelected = effectiveNextOption?.toStatus === option.toStatus;
                return (
                  <button
                    key={option.toStatus}
                    type="button"
                    onClick={() => setSelectedNextStatus(option.toStatus)}
                    className={`w-full rounded-sm border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-ink bg-parchment/80'
                        : 'border-line bg-surface hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-ink">
                        → {option.label}
                      </span>
                      <span
                        className={`rounded-sm border px-2.5 py-0.5 text-[11px] font-semibold ${
                          option.enabled
                            ? 'border-[#059669]/25 bg-[#D1FAE5] text-[#047857]'
                            : 'border-[#D97706]/30 bg-[#FEF3C7] text-[#B45309]'
                        }`}
                      >
                        {option.enabled ? 'Siap Dipindah' : 'Syarat Belum Lengkap'}
                      </span>
                    </div>

                    {option.blockedReasons.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#B45309]">
                        {option.blockedReasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <Textarea
              label="Catatan Transisi (Opsional)"
              placeholder="Catatan untuk riwayat perubahan status..."
              rows={2}
              value={statusNotes}
              onChange={(event) => setStatusNotes(event.target.value)}
            />

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={!effectiveNextOption?.enabled}
              loading={transitionMutation.isPending}
            >
              Pindahkan ke Tahap Ini
            </Button>
          </form>
        )}
      </section>

      {/* 2. Panel Review Desain (hanya tampil saat desain belum disetujui pada tahap awal) */}
      {showDesignReviewForm ? (
        <section className="rounded-sm border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
          <p className="eyebrow">Cek File &amp; Pra-Cetak</p>
          <h2 className="mt-1 font-display text-lg font-semibold text-ink">Review Desain</h2>

          <div className="mt-4 space-y-3">
            <Textarea
              label="Catatan Review Desain"
              placeholder="Wajib diisi jika meminta revisi desain ke pelanggan..."
              rows={3}
              value={designReviewNotes}
              onChange={(event) => setDesignReviewNotes(event.target.value)}
            />

            <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={
                  designMutation.isPending &&
                  designMutation.variables?.designStatus === DESIGN_STATUS.APPROVED
                }
                disabled={designMutation.isPending}
                onClick={() => handleReviewDesign(DESIGN_STATUS.APPROVED)}
              >
                Setujui Desain
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={
                  designMutation.isPending &&
                  designMutation.variables?.designStatus === DESIGN_STATUS.NEED_REVISION
                }
                disabled={designMutation.isPending}
                onClick={() => handleReviewDesign(DESIGN_STATUS.NEED_REVISION)}
              >
                Minta Revisi
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      {/* 3. Panel Ongkos Kirim & Kurir/Resi (Kontekstual) */}
      {showLogisticsSection ? (
        <section className="rounded-sm border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
          <p className="eyebrow">Logistik &amp; Pengiriman</p>
          <h2 className="mt-1 font-display text-lg font-semibold text-ink">
            {isPickup ? 'Pengambilan di Workshop' : 'Ongkos Kirim & Nomor Resi'}
          </h2>

          {isPickup ? (
            <div className="mt-4 rounded-sm border border-line bg-parchment/80 p-3.5 text-xs leading-relaxed text-ink">
              <p className="font-semibold">Ambil Langsung di Workshop (Rp 0)</p>
              <p className="mt-1 text-muted">
                Pesanan ini diambil langsung di workshop sehingga tidak memerlukan input ongkos
                kirim ekspedisi maupun nomor resi.
              </p>
            </div>
          ) : (
            <>
              {canEditShippingFee ? (
                <form
                  onSubmit={handleShippingCostSubmit}
                  className={`mt-4 space-y-3 ${showShipmentForm ? 'border-b border-line pb-5' : ''}`}
                >
                  <Input
                    label="Ongkos Kirim (Rp)"
                    type="number"
                    min={0}
                    step={1}
                    value={shippingCostInput}
                    onChange={(event) => setShippingCostInput(event.target.value)}
                    hint={`Ongkir saat ini: ${formatRupiah(order.shippingCost)} (${getPaymentSchemeLabel(order.paymentScheme, order.dpPercentSnapshot)}).`}
                  />
                  <Input
                    label="Catatan Ongkir (Opsional)"
                    placeholder="Mis. JNE REG 2 kg"
                    value={shippingCostNotes}
                    onChange={(event) => setShippingCostNotes(event.target.value)}
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    loading={shippingCostMutation.isPending}
                  >
                    Simpan / Revisi Ongkir
                  </Button>
                </form>
              ) : (
                <div
                  className={`mt-4 rounded-sm border border-line bg-parchment/80 px-3.5 py-2.5 text-xs text-ink ${
                    showShipmentForm || showReadOnlyShipment ? 'mb-4' : ''
                  }`}
                >
                  <span className="font-semibold">Ongkos Kirim:</span>{' '}
                  <span className="tabular-price font-mono font-bold">
                    {formatRupiah(order.shippingCost)}
                  </span>{' '}
                  <span className="text-muted">
                    — {isPaidInFull ? 'Terkunci (Lunas)' : 'Terkunci'}
                  </span>
                </div>
              )}

              {showShipmentForm ? (
                <form onSubmit={handleShipmentSubmit} className="mt-4 space-y-3">
                  <Select
                    label="Kurir Resmi"
                    value={shippingCourier}
                    onChange={(event) => setShippingCourier(event.target.value as CourierCode)}
                  >
                    {COURIERS.map((courier) => (
                      <option key={courier.code} value={courier.code}>
                        {courier.name} ({courier.code})
                      </option>
                    ))}
                  </Select>

                  <Input
                    label="Layanan Kurir (Opsional)"
                    placeholder="Contoh: REG / YES / Kargo"
                    value={shippingService}
                    onChange={(event) => setShippingService(event.target.value)}
                  />

                  <Input
                    label="Nomor Resi"
                    placeholder="Contoh: JNE-123456789"
                    value={trackingReceiptNumber}
                    onChange={(event) => setTrackingReceiptNumber(event.target.value)}
                    hint="4–40 karakter huruf, angka, atau tanda hubung (-)."
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="w-full"
                    loading={shipmentMutation.isPending}
                  >
                    Simpan Kurir &amp; Resi
                  </Button>

                  {order.trackingUrl ? (
                    <a
                      href={order.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-touch w-full items-center justify-center rounded-sm border border-line-strong bg-parchment px-4 font-display text-xs font-semibold text-ink transition-colors hover:border-ink"
                    >
                      Buka Lacak Resi Eksternal ({order.courierInfo?.name ?? order.shippingCourier})
                      ↗
                    </a>
                  ) : null}
                </form>
              ) : showReadOnlyShipment ? (
                <div className="space-y-2.5 rounded-sm border border-line bg-parchment/60 p-3.5 text-xs">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Kurir &amp; Layanan
                    </p>
                    <p className="mt-0.5 font-semibold text-ink">
                      {order.courierInfo?.name ?? order.shippingCourier ?? '—'}
                      {order.shippingService ? ` (${order.shippingService})` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Nomor Resi
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-ink tabular-nums">
                      {order.trackingReceiptNumber ?? '—'}
                    </p>
                  </div>
                  {order.trackingUrl ? (
                    <a
                      href={order.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-touch w-full items-center justify-center rounded-sm border border-line-strong bg-surface px-4 font-display text-xs font-semibold text-ink transition-colors hover:border-ink"
                    >
                      Buka Lacak Resi Eksternal ({order.courierInfo?.name ?? order.shippingCourier})
                      ↗
                    </a>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {/* 4. Panel Template WhatsApp Cepat (Ringkas / Collapsible) */}
      <details className="rounded-sm border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Komunikasi Pelanggan</p>
            <h2 className="mt-1 font-display text-base font-semibold text-ink">
              Template Pesan WhatsApp ({waTemplates.length})
            </h2>
          </div>
          <span className="rounded-sm border border-line bg-parchment px-3 py-1 text-[11px] font-semibold text-muted">
            Buka / Tutup
          </span>
        </summary>

        <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
          Tautan <span className="font-mono">wa.me</span> ke{' '}
          <span className="font-mono tabular-nums">{order.customerWhatsapp}</span>:
        </p>

        <ul className="mt-3 space-y-2">
          {waTemplates.map((tpl) => (
            <li
              key={tpl.key}
              className="flex items-center justify-between gap-2 rounded-sm border border-line bg-parchment/70 px-3 py-2"
            >
              <span className="min-w-0 truncate font-display text-xs font-semibold text-ink">
                {tpl.label}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openWaLink(order.customerWhatsapp, tpl.message)}
                  className="inline-flex min-h-touch items-center rounded-sm bg-ink px-3 font-display text-[11px] font-semibold text-white transition-colors hover:bg-obsidian-elevated"
                >
                  WA ↗
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyWaText(tpl.message)}
                  className="inline-flex min-h-touch items-center rounded-sm border border-line-strong bg-surface px-3 font-display text-[11px] font-semibold text-ink transition-colors hover:border-ink"
                >
                  Salin
                </button>
              </div>
            </li>
          ))}
        </ul>
      </details>

      {/* 5. Panel Penyesuaian (Diskon, Alamat, Catatan Admin) */}
      <section className="space-y-4 rounded-sm border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
        <div>
          <p className="eyebrow">Penyesuaian Data</p>
          <h2 className="mt-1 font-display text-lg font-semibold text-ink">
            Diskon, Alamat &amp; Catatan
          </h2>
        </div>

        {canEditDiscount ? (
          <details className="rounded-sm border border-line bg-parchment/70 p-3.5">
            <summary className="cursor-pointer font-display text-xs font-semibold text-ink">
              Atur Diskon Pesanan (Saat ini{' '}
              <span className="font-mono tabular-nums">{formatRupiah(order.discountAmount)}</span>)
            </summary>
            <form
              onSubmit={handleDiscountSubmit}
              className="mt-3 space-y-3 border-t border-line pt-3"
            >
              <Input
                label="Nominal Diskon (Rp)"
                type="number"
                min={0}
                step={1}
                value={discountAmountInput}
                onChange={(event) => setDiscountAmountInput(event.target.value)}
              />
              <Input
                label="Catatan Diskon (Opsional)"
                placeholder="Contoh: Promo komunitas 10%"
                value={discountNote}
                onChange={(event) => setDiscountNote(event.target.value)}
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                className="w-full"
                loading={discountMutation.isPending}
              >
                Simpan Diskon
              </Button>
            </form>
          </details>
        ) : null}

        <details className="rounded-sm border border-line bg-parchment/70 p-3.5">
          <summary className="cursor-pointer font-display text-xs font-semibold text-ink">
            Catatan Internal Admin &amp; Estimasi Selesai
          </summary>
          <form onSubmit={handleNotesSubmit} className="mt-3 space-y-3 border-t border-line pt-3">
            <Input
              label="Estimasi Selesai"
              type="date"
              value={estimatedFinishDate}
              onChange={(event) => setEstimatedFinishDate(event.target.value)}
            />
            <Textarea
              label="Catatan Admin Internal"
              placeholder="Catatan internal workshop (tidak ditampilkan ke tracker publik)..."
              rows={3}
              value={adminNotes}
              onChange={(event) => setAdminNotes(event.target.value)}
            />
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              className="w-full"
              loading={notesMutation.isPending}
            >
              Simpan Catatan
            </Button>
          </form>
        </details>

        <details className="rounded-sm border border-line bg-parchment/70 p-3.5">
          <summary className="cursor-pointer font-display text-xs font-semibold text-ink">
            Edit Metode Kirim, Penerima &amp; Alamat
          </summary>
          <form onSubmit={handleAddressSubmit} className="mt-3 space-y-3 border-t border-line pt-3">
            <Select
              label="Metode Pemenuhan"
              value={editFulfillmentType}
              disabled={isTerminal}
              onChange={(event) => setEditFulfillmentType(event.target.value as FulfillmentType)}
            >
              <option value={FULFILLMENT_TYPE.SHIP}>
                {FULFILLMENT_LABELS[FULFILLMENT_TYPE.SHIP]}
              </option>
              <option value={FULFILLMENT_TYPE.PICKUP}>
                {FULFILLMENT_LABELS[FULFILLMENT_TYPE.PICKUP]}
              </option>
            </Select>
            <Input
              label="Nama Penerima / Pelanggan"
              disabled={isTerminal}
              value={editCustomerName}
              onChange={(event) => setEditCustomerName(event.target.value)}
            />
            <Input
              label="Nomor WhatsApp"
              disabled={isTerminal}
              value={editCustomerWhatsapp}
              onChange={(event) => setEditCustomerWhatsapp(event.target.value)}
            />
            {editFulfillmentType === FULFILLMENT_TYPE.SHIP ? (
              <>
                <Input
                  label="Provinsi"
                  disabled={isTerminal}
                  value={editProvinceName}
                  onChange={(event) => setEditProvinceName(event.target.value)}
                />
                <Input
                  label="Kota / Kabupaten"
                  disabled={isTerminal}
                  value={editCityName}
                  onChange={(event) => setEditCityName(event.target.value)}
                />
                <Input
                  label="Kecamatan"
                  disabled={isTerminal}
                  value={editDistrictName}
                  onChange={(event) => setEditDistrictName(event.target.value)}
                />
                <Input
                  label="Kode Pos (5 digit)"
                  disabled={isTerminal}
                  value={editPostalCode}
                  onChange={(event) => setEditPostalCode(event.target.value)}
                />
                <Textarea
                  label="Alamat Lengkap"
                  rows={2}
                  disabled={isTerminal}
                  value={editFullAddress}
                  onChange={(event) => setEditFullAddress(event.target.value)}
                />
              </>
            ) : null}
            {!isTerminal ? (
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                className="w-full"
                loading={addressMutation.isPending}
              >
                Simpan Data Penerima &amp; Alamat
              </Button>
            ) : null}
          </form>
        </details>
      </section>

      {/* 6. Zona Pembatalan & Refund */}
      {canCancelOrder ? (
        <section className="rounded-sm border border-[#DC2626]/30 bg-[#FEE2E2]/45 p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
          <p className="text-xs font-semibold text-[#B91C1C]">Tindakan Berisiko</p>
          <h2 className="mt-1 font-display text-lg font-semibold text-ink">
            Pembatalan &amp; Refund
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Membatalkan pesanan tidak dapat dikembalikan ke antrean produksi. Dana terverifikasi
            tercatat:{' '}
            <span className="tabular-price font-semibold text-ink">
              {formatRupiah(totalVerifiedPaid)}
            </span>
            .
          </p>
          <Button
            type="button"
            variant="danger"
            size="sm"
            className="mt-4 w-full"
            onClick={() => handleOpenCancelModal()}
          >
            Batalkan Pesanan
          </Button>
        </section>
      ) : null}

      <Modal
        open={cancelModalOpen}
        onClose={() => {
          if (!cancelMutation.isPending) setCancelModalOpen(false);
        }}
        title={`Batalkan Pesanan #${order.orderCode}`}
        description="Catat alasan pembatalan dan nominal refund apabila ada pembayaran yang sudah terverifikasi."
        size="sm"
        footer={
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={cancelMutation.isPending}
              onClick={() => setCancelModalOpen(false)}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={cancelMutation.isPending}
              onClick={handleConfirmCancel}
            >
              Ya, Batalkan Order
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Textarea
            label="Alasan Pembatalan"
            placeholder="Contoh: Dibatalkan atas permintaan pelanggan sebelum cetak."
            rows={3}
            value={cancelReason}
            onChange={(event) => {
              setCancelReason(event.target.value);
              if (cancelFormError) setCancelFormError(null);
            }}
            hint="Minimal 3 karakter."
          />

          <Input
            label="Nominal Refund (Rp)"
            type="number"
            min={0}
            max={totalVerifiedPaid}
            step={1}
            value={refundAmountInput}
            onChange={(event) => {
              setRefundAmountInput(event.target.value);
              if (cancelFormError) setCancelFormError(null);
            }}
            hint={`Maksimal sesuai pembayaran terverifikasi: ${formatRupiah(totalVerifiedPaid)}.`}
          />

          {cancelFormError ? (
            <p className="text-xs font-medium text-status-err" role="alert">
              {cancelFormError}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={rejectCancelModalOpen}
        onClose={() => {
          if (!rejectCancelMutation.isPending) setRejectCancelModalOpen(false);
        }}
        title={`Tolak Pengajuan Batal #${order.orderCode}`}
        description="Berikan alasan jelas kepada pelanggan mengapa pengajuan pembatalan ditolak."
        size="sm"
        footer={
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={rejectCancelMutation.isPending}
              onClick={() => setRejectCancelModalOpen(false)}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={rejectCancelMutation.isPending}
              onClick={handleConfirmRejectCancel}
            >
              Tolak Pengajuan
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Textarea
            label="Alasan Penolakan"
            placeholder="Contoh: Kain sudah dipotong / masuk jadwal sablon"
            rows={3}
            value={rejectCancelNote}
            onChange={(event) => {
              setRejectCancelNote(event.target.value);
              if (rejectCancelFormError) setRejectCancelFormError(null);
            }}
            hint="Minimal 5 karakter."
          />

          {rejectCancelFormError ? (
            <p className="text-xs font-medium text-status-err" role="alert">
              {rejectCancelFormError}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
