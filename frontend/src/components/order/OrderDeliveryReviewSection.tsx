import { useMutation } from '@tanstack/react-query';
import {
  PRODUCTION_STATUS,
  RECEIVED_BY_ROLE,
  type OrderDetailDto,
  type OrderReviewableModelDto,
  type ReceivedByRole,
} from '@yng/shared';
import {
  CheckCircle2,
  Clock,
  ImagePlus,
  MessageSquarePlus,
  PackageCheck,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { confirmOrderReceived, uploadOrderDeliveryProof } from '../../services/orderService';
import { createOrderReview, uploadOrderReviewPhoto } from '../../services/reviewService';
import { extractApiError } from '../../utils/apiError';
import { formatLocalizedWibDateTime } from '../../utils/localizedLabels';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/toastContext';

interface OrderDeliveryReviewSectionProps {
  order: OrderDetailDto;
  onOrderUpdated: () => Promise<void> | void;
}

function getReceivedByRoleLabel(
  role: ReceivedByRole | null,
  pick: (idText: string, enText: string) => string
): string {
  switch (role) {
    case RECEIVED_BY_ROLE.USER:
      return pick('Dikonfirmasi Pelanggan', 'Confirmed by Customer');
    case RECEIVED_BY_ROLE.ADMIN:
      return pick('Override Darurat Admin', 'Admin Emergency Override');
    case RECEIVED_BY_ROLE.SYSTEM:
      return pick('Otomatis Sistem (7 Hari)', 'System Auto-Complete (7 Days)');
    default:
      return pick('Selesai', 'Completed');
  }
}

export function OrderDeliveryReviewSection({
  order,
  onOrderUpdated,
}: OrderDeliveryReviewSectionProps) {
  const { locale, pick } = useLanguage();
  const { toast } = useToast();

  // State konfirmasi penerimaan barang
  const [deliveryNote, setDeliveryNote] = useState('');
  const [selectedProofFile, setSelectedProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [uploadedProofUrl, setUploadedProofUrl] = useState<string | null>(order.deliveryProofUrl);
  const [pendingChainedModal, setPendingChainedModal] = useState(false);

  // State modal ulasan berantai
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewModalFromConfirm, setReviewModalFromConfirm] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<number | null>(null);
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [reviewPhotoFile, setReviewPhotoFile] = useState<File | null>(null);
  const [reviewPhotoPreview, setReviewPhotoPreview] = useState<string | null>(null);

  const unreviewedModels = useMemo<OrderReviewableModelDto[]>(
    () => order.reviewableModels.filter((item) => !item.alreadyReviewed),
    [order.reviewableModels]
  );

  useEffect(() => {
    setUploadedProofUrl(order.deliveryProofUrl);
  }, [order.deliveryProofUrl]);

  useEffect(() => {
    if (!selectedProofFile) {
      setProofPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(selectedProofFile);
    setProofPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedProofFile]);

  useEffect(() => {
    if (!reviewPhotoFile) {
      setReviewPhotoPreview(null);
      return;
    }
    const objectUrl = URL.createObjectURL(reviewPhotoFile);
    setReviewPhotoPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [reviewPhotoFile]);

  useEffect(() => {
    if (
      pendingChainedModal &&
      order.productionStatus === PRODUCTION_STATUS.COMPLETED &&
      unreviewedModels.length > 0
    ) {
      setPendingChainedModal(false);
      setSelectedModelId(unreviewedModels[0].modelId);
      setRating(5);
      setComment('');
      setReviewPhotoFile(null);
      setReviewModalFromConfirm(true);
      setReviewModalOpen(true);
    }
  }, [order.productionStatus, pendingChainedModal, unreviewedModels]);

  const confirmMutation = useMutation({
    mutationFn: async () => {
      if (selectedProofFile) {
        await uploadOrderDeliveryProof(order.transactionUuid, selectedProofFile);
      }
      return confirmOrderReceived(order.transactionUuid, {
        deliveryNote: deliveryNote.trim() ? deliveryNote.trim() : null,
      });
    },
    onSuccess: async () => {
      setSelectedProofFile(null);
      setDeliveryNote('');
      setPendingChainedModal(true);
      toast(
        pick(
          'Pesanan dikonfirmasi telah diterima. Terima kasih!',
          'Order confirmed as received. Thank you!'
        ),
        'ok'
      );
      await onOrderUpdated();
    },
    onError: (err) => {
      const parsed = extractApiError(
        err,
        pick('Gagal mengonfirmasi penerimaan pesanan.', 'Failed to confirm order delivery.')
      );
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  const submitReviewMutation = useMutation({
    mutationFn: async () => {
      if (!selectedModelId) {
        throw new Error(pick('Pilih produk yang ingin diulas.', 'Please select a product.'));
      }
      let photoStoragePath: string | null = null;
      if (reviewPhotoFile) {
        const uploaded = await uploadOrderReviewPhoto(order.transactionUuid, reviewPhotoFile);
        photoStoragePath = uploaded.storagePath;
      }
      return createOrderReview({
        orderUuid: order.transactionUuid,
        garmentModelId: selectedModelId,
        rating,
        comment: comment.trim(),
        photoStoragePath,
      });
    },
    onSuccess: async () => {
      toast(
        pick(
          'Ulasanmu berhasil disimpan. Terima kasih atas masukannya!',
          'Your review has been published. Thank you for the feedback!'
        ),
        'ok'
      );
      setReviewModalOpen(false);
      setReviewModalFromConfirm(false);
      setComment('');
      setReviewPhotoFile(null);
      await onOrderUpdated();
    },
    onError: (err) => {
      const parsed = extractApiError(
        err,
        pick('Gagal mengirim ulasan produk.', 'Failed to submit product review.')
      );
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  function handleProofFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast(pick('Ukuran foto maksimal 5 MB.', 'Maximum photo size is 5 MB.'), 'warn');
      return;
    }
    setSelectedProofFile(file);
  }

  function handleReviewPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast(pick('Ukuran foto maksimal 5 MB.', 'Maximum photo size is 5 MB.'), 'warn');
      return;
    }
    setReviewPhotoFile(file);
  }

  function openReviewForModel(modelId: number) {
    setSelectedModelId(modelId);
    setRating(5);
    setComment('');
    setReviewPhotoFile(null);
    setReviewModalFromConfirm(false);
    setReviewModalOpen(true);
  }

  const isCompleted = order.productionStatus === PRODUCTION_STATUS.COMPLETED;
  const shouldRenderSection =
    order.canConfirmReceived ||
    isCompleted ||
    Boolean(order.receivedAt || order.deliveryProofUrl || order.reviews.length > 0);

  if (!shouldRenderSection) {
    return null;
  }

  return (
    <>
      {/* State-Driven: Hanya muncul saat pesanan berstatus SHIPPING / Siap Diambil */}
      {order.canConfirmReceived ? (
        <section className="rounded-sm border border-line-strong bg-surface p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
            <div>
              <p className="eyebrow">{pick('Konfirmasi Pelanggan', 'Customer Confirmation')}</p>
              <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                {pick('Konfirmasi Pesanan Diterima', 'Confirm Order Received')}
              </h2>
            </div>
            <PackageCheck
              size={20}
              strokeWidth={1.6}
              className="shrink-0 text-crimson"
              aria-hidden="true"
            />
          </div>

          <div className="mt-4 space-y-4">
            {order.autoCompleteAt ? (
              <div className="flex items-start gap-2.5 rounded-sm border border-line bg-parchment px-3.5 py-2.5 text-xs text-ink-muted">
                <Clock
                  size={15}
                  strokeWidth={1.6}
                  className="mt-0.5 shrink-0 text-ink"
                  aria-hidden="true"
                />
                <p>
                  {pick(
                    `Jika tidak ada konfirmasi, pesanan akan otomatis selesai pada ${formatLocalizedWibDateTime(order.autoCompleteAt, locale)} (7 hari setelah dikirim).`,
                    `If unconfirmed, this order will auto-complete on ${formatLocalizedWibDateTime(order.autoCompleteAt, locale)} (7 days after shipping).`
                  )}
                </p>
              </div>
            ) : null}

            {/* Upload Foto Bukti Penerimaan (Opsional dengan catatan garansi) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-ink">
                  {pick('Foto Bukti Barang Diterima (Opsional)', 'Delivery Proof Photo (Optional)')}
                </label>
                {selectedProofFile ? (
                  <button
                    type="button"
                    onClick={() => setSelectedProofFile(null)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-crimson hover:underline"
                  >
                    <X size={12} />
                    {pick('Hapus Foto', 'Remove Photo')}
                  </button>
                ) : null}
              </div>

              <div className="flex items-start gap-2 rounded-sm border border-status-warn/30 bg-status-warn/5 px-3 py-2 text-[11px] text-ink">
                <ShieldAlert
                  size={14}
                  className="mt-0.5 shrink-0 text-status-warn"
                  aria-hidden="true"
                />
                <span>
                  {pick(
                    'Opsional â€” sangat disarankan mengunggah foto paket/barang untuk memudahkan klaim garansi jika ada kendala.',
                    'Optional â€” strongly recommended to upload a package/product photo to support warranty claims if anything is amiss.'
                  )}
                </span>
              </div>

              {proofPreviewUrl || uploadedProofUrl ? (
                <div className="overflow-hidden rounded-sm border border-line bg-stone">
                  <img
                    src={proofPreviewUrl ?? uploadedProofUrl ?? ''}
                    alt={pick('Pratinjau foto penerimaan', 'Delivery proof preview')}
                    className="max-h-48 w-full object-contain"
                  />
                </div>
              ) : null}

              <label className="btn-secondary inline-flex w-full cursor-pointer items-center justify-center gap-2 text-xs">
                <ImagePlus size={15} strokeWidth={1.6} aria-hidden="true" />
                <span>
                  {selectedProofFile
                    ? selectedProofFile.name
                    : pick(
                        'Pilih Foto Paket / Produk (JPG/PNG/WebP)',
                        'Choose Package / Product Photo'
                      )}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleProofFileChange}
                  disabled={confirmMutation.isPending}
                  className="sr-only"
                />
              </label>
            </div>

            {/* Catatan Opsional */}
            <div>
              <label
                htmlFor="delivery-confirm-note"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                {pick('Catatan Penerimaan (Opsional)', 'Delivery Note (Optional)')}
              </label>
              <textarea
                id="delivery-confirm-note"
                rows={2}
                maxLength={500}
                value={deliveryNote}
                onChange={(event) => setDeliveryNote(event.target.value)}
                disabled={confirmMutation.isPending}
                placeholder={pick(
                  'Mis. Paket diterima lengkap dalam kondisi baik.',
                  'E.g., Received complete in good condition.'
                )}
                className="input-sharp min-h-[68px] resize-y py-2 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => confirmMutation.mutate()}
              disabled={confirmMutation.isPending}
              className="btn-primary w-full text-xs uppercase tracking-[0.08em]"
            >
              <CheckCircle2 size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>
                {confirmMutation.isPending
                  ? pick('Memproses Konfirmasi...', 'Confirming...')
                  : pick('Konfirmasi Pesanan Diterima', 'Confirm Order Received')}
              </span>
            </button>
          </div>
        </section>
      ) : null}

      {/* Ringkasan Penerimaan & Ulasan saat COMPLETED */}
      {isCompleted ? (
        <section className="space-y-5 rounded-sm border border-line bg-surface p-5 sm:p-6">
          <div className="border-b border-line pb-4">
            <p className="eyebrow">{pick('Penyelesaian & Ulasan', 'Completion & Reviews')}</p>
            <h2 className="mt-1 font-display text-lg font-semibold text-ink">
              {pick('Penerimaan Pesanan & Ulasan Produk', 'Delivery Summary & Reviews')}
            </h2>
          </div>

          {/* Ringkasan Penerimaan */}
          <div className="space-y-2.5 rounded-sm border border-line bg-parchment p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                {getReceivedByRoleLabel(order.receivedByRole, pick)}
              </span>
              {order.receivedAt ? (
                <span className="tabular-price text-ink-muted">
                  {formatLocalizedWibDateTime(order.receivedAt, locale)}
                </span>
              ) : null}
            </div>
            {order.deliveryNote ? (
              <p className="text-ink-muted">â€œ{order.deliveryNote}â€</p>
            ) : null}
            {order.deliveryProofUrl ? (
              <div className="pt-1">
                <a
                  href={order.deliveryProofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block overflow-hidden rounded-sm border border-line bg-surface transition hover:border-ink"
                >
                  <img
                    src={order.deliveryProofUrl}
                    alt={pick('Bukti barang diterima', 'Delivery proof')}
                    className="h-24 w-32 object-cover"
                  />
                </a>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {pick(
                    'Foto bukti penerimaan (klik untuk perbesar)',
                    'Delivery proof photo (click to enlarge)'
                  )}
                </p>
              </div>
            ) : null}
          </div>

          {/* Produk yang Belum Diulas */}
          {unreviewedModels.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
                {pick('Beri Ulasan Produkmu', 'Rate Your Products')}
              </p>
              <div className="space-y-2">
                {unreviewedModels.map((model) => (
                  <div
                    key={model.modelId}
                    className="flex items-center justify-between gap-3 rounded-sm border border-line bg-surface p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {model.modelImageUrl ? (
                        <img
                          src={model.modelImageUrl}
                          alt={model.modelName}
                          className="h-10 w-10 shrink-0 rounded-sm border border-line object-cover"
                        />
                      ) : null}
                      <p className="truncate text-xs font-semibold text-ink">{model.modelName}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openReviewForModel(model.modelId)}
                      className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
                    >
                      <MessageSquarePlus size={14} strokeWidth={1.6} aria-hidden="true" />
                      <span>{pick('Tulis Ulasan', 'Write Review')}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Daftar Ulasan yang Sudah Dikirim */}
          {order.reviews.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
                {pick('Ulasan Terkirim', 'Submitted Reviews')}
              </p>
              <div className="space-y-2.5">
                {order.reviews.map((review) => (
                  <div
                    key={review.uuid}
                    className="space-y-2 rounded-sm border border-line bg-parchment/70 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{review.modelName}</span>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, index) => (
                          <Star
                            key={index}
                            size={13}
                            className={
                              index < review.rating
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-line-strong'
                            }
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                    </div>
                    {review.comment ? (
                      <p className="leading-relaxed text-ink">{review.comment}</p>
                    ) : null}
                    {review.photoUrl ? (
                      <a
                        href={review.photoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block overflow-hidden rounded-sm border border-line bg-surface"
                      >
                        <img
                          src={review.photoUrl}
                          alt={review.modelName}
                          className="h-20 w-20 object-cover"
                        />
                      </a>
                    ) : null}
                    <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                      <span className="tabular-price">
                        {formatLocalizedWibDateTime(review.createdAt, locale)}
                      </span>
                      {review.isHidden ? (
                        <span className="rounded-sm border border-status-warn/40 bg-status-warn/10 px-2 py-0.5 text-[10px] font-semibold text-status-warn">
                          {pick('Disembunyikan Moderator', 'Hidden by Moderator')}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Modal Berantai / Penulisan Ulasan Produk Terverifikasi */}
      <Modal
        open={reviewModalOpen}
        onClose={() => {
          if (!submitReviewMutation.isPending) {
            setReviewModalOpen(false);
          }
        }}
        title={
          reviewModalFromConfirm
            ? pick(
                'Terima kasih! Bagaimana hasil pesananmu?',
                'Thank you! How did your order turn out?'
              )
            : pick('Tulis Ulasan Produk', 'Write Product Review')
        }
        size="md"
      >
        <div className="space-y-4">
          {unreviewedModels.length > 1 ? (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                {pick('Pilih Model Produk', 'Select Product Model')}
              </label>
              <div className="flex flex-wrap gap-2">
                {unreviewedModels.map((model) => {
                  const active = selectedModelId === model.modelId;
                  return (
                    <button
                      key={model.modelId}
                      type="button"
                      onClick={() => setSelectedModelId(model.modelId)}
                      className={`rounded-sm border px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-ink bg-ink text-white'
                          : 'border-line bg-surface text-ink hover:border-ink'
                      }`}
                    >
                      {model.modelName}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : unreviewedModels[0] ? (
            <div className="flex items-center gap-3 rounded-sm border border-line bg-parchment p-3">
              {unreviewedModels[0].modelImageUrl ? (
                <img
                  src={unreviewedModels[0].modelImageUrl}
                  alt={unreviewedModels[0].modelName}
                  className="h-11 w-11 rounded-sm border border-line object-cover"
                />
              ) : null}
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                  {pick('Pembelian Terverifikasi', 'Verified Purchase')}
                </p>
                <p className="font-display text-sm font-semibold text-ink">
                  {unreviewedModels[0].modelName}
                </p>
              </div>
            </div>
          ) : null}

          <div>
            <p className="mb-2 text-xs font-semibold text-ink">
              {pick('Penilaian Bintang', 'Star Rating')}
            </p>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  aria-label={pick(`${value} bintang`, `${value} stars`)}
                  className="rounded-sm p-1 transition hover:scale-110"
                >
                  <Star
                    size={28}
                    className={
                      value <= rating
                        ? 'fill-amber-400 text-amber-500'
                        : 'text-line-strong hover:text-amber-400'
                    }
                  />
                </button>
              ))}
              <span className="ml-2 font-sans text-xs font-semibold text-ink tabular-nums">
                {rating} / 5
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="order-review-comment"
              className="mb-1.5 block text-xs font-semibold text-ink"
            >
              {pick(
                'Ulasan Bahan, Jahitan & Sablon (Opsional)',
                'Feedback on Fabric, Stitching & Print (Optional)'
              )}
            </label>
            <textarea
              id="order-review-comment"
              rows={3}
              maxLength={1500}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder={pick(
                'Bagikan pengalamanmu memakai produk custom ini...',
                'Share your experience with this custom garment...'
              )}
              className="input-sharp min-h-[84px] resize-y py-2 text-sm"
            />
            <p className="mt-1 text-right font-sans text-[11px] text-ink-muted tabular-nums">
              {comment.length}/1500
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">
                {pick('Foto Hasil Produk (Opsional)', 'Product Photo (Optional)')}
              </span>
              {reviewPhotoFile ? (
                <button
                  type="button"
                  onClick={() => setReviewPhotoFile(null)}
                  className="text-xs font-semibold text-crimson hover:underline"
                >
                  {pick('Hapus Foto', 'Remove')}
                </button>
              ) : null}
            </div>
            {reviewPhotoPreview ? (
              <div className="overflow-hidden rounded-sm border border-line bg-stone">
                <img
                  src={reviewPhotoPreview}
                  alt={pick('Pratinjau foto ulasan', 'Review photo preview')}
                  className="max-h-44 w-full object-contain"
                />
              </div>
            ) : null}
            <label className="btn-secondary inline-flex w-full cursor-pointer items-center justify-center gap-2 text-xs">
              <ImagePlus size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>
                {reviewPhotoFile
                  ? reviewPhotoFile.name
                  : pick('Unggah Foto Ulasan (JPG/PNG/WebP)', 'Upload Review Photo')}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleReviewPhotoChange}
                disabled={submitReviewMutation.isPending}
                className="sr-only"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setReviewModalOpen(false)}
              disabled={submitReviewMutation.isPending}
              className="btn-secondary text-xs"
            >
              {pick('Nanti Saja', 'Later')}
            </button>
            <button
              type="button"
              onClick={() => submitReviewMutation.mutate()}
              disabled={submitReviewMutation.isPending || !selectedModelId}
              className="btn-primary text-xs"
            >
              {submitReviewMutation.isPending
                ? pick('Mengirim Ulasan...', 'Submitting...')
                : pick('Kirim Ulasan', 'Submit Review')}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
