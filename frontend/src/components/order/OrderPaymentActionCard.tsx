import {
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  type OrderPaymentDto,
  type PaymentMethod,
  type ProductionStatus,
  type PublicPaymentAccountDto,
  type Rupiah,
} from '@yng/shared';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Clock, Copy, Maximize2, QrCode, Upload, X } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { formatRupiah } from '../../utils/formatRupiah';
import {
  formatLocalizedWibDateTime,
  getLocalizedPaymentStageLabel,
  localizePaymentInstructions,
} from '../../utils/localizedLabels';
import { TAB_SPRING } from '../../utils/motion';
import { PaymentBadge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { PaymentDeadlineCountdown } from './PaymentDeadlineCountdown';

const PROOF_ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PROOF_MAX_BYTES = 5 * 1024 * 1024;

export interface SubmitPaymentProofInput {
  paymentUuid: string;
  paymentMethod: PaymentMethod;
  paymentAccountId: number | null;
  file: File;
}

export interface OrderPaymentActionCardProps {
  payments: readonly OrderPaymentDto[];
  paymentAccounts: readonly PublicPaymentAccountDto[];
  productionStatus: ProductionStatus;
  dpPercentSnapshot: number | null;
  shippingCost: Rupiah;
  paymentDeadlineAt?: string | null;
  isUploading: boolean;
  uploadError: string | null;
  onClearUploadError: () => void;
  onCopy: (text: string, label: string) => void;
  onSubmitProof: (payload: SubmitPaymentProofInput) => void;
}

/**
 * Kartu aksi pembayaran terpadu above-the-fold: Segmented Tabs metode bayar (QRIS / Bank)
 * di atas 2 kolom (kiri: detail rekening/QRIS + salin 1-klik, kanan: drag-and-drop upload bukti + CTA Crimson).
 */
export function OrderPaymentActionCard({
  payments,
  paymentAccounts,
  productionStatus,
  dpPercentSnapshot,
  shippingCost,
  paymentDeadlineAt,
  isUploading,
  uploadError,
  onClearUploadError,
  onCopy,
  onSubmitProof,
}: OrderPaymentActionCardProps) {
  const { locale, t, pick } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const unverifiedPayments = useMemo(() => {
    const hasUnverifiedDp = payments.some(
      (p) => p.paymentStage === 'DP' && p.status !== PAYMENT_STATUS.VERIFIED
    );
    return payments.filter(
      (p) =>
        p.status !== PAYMENT_STATUS.VERIFIED &&
        !(hasUnverifiedDp && p.paymentStage === 'SETTLEMENT')
    );
  }, [payments]);

  // Urutkan QRIS terlebih dahulu, diikuti Transfer Bank
  const sortedAccounts = useMemo(() => {
    const qris = paymentAccounts.filter((acc) => acc.method === PAYMENT_METHOD.QRIS);
    const banks = paymentAccounts.filter((acc) => acc.method === PAYMENT_METHOD.BANK_TRANSFER);
    return [...qris, ...banks];
  }, [paymentAccounts]);

  const qrisCount = useMemo(
    () => sortedAccounts.filter((acc) => acc.method === PAYMENT_METHOD.QRIS).length,
    [sortedAccounts]
  );

  const [selectedPaymentUuid, setSelectedPaymentUuid] = useState<string>('');
  const [activeAccountId, setActiveAccountId] = useState<number | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showReupload, setShowReupload] = useState(false);
  const [qrisModalAccount, setQrisModalAccount] = useState<PublicPaymentAccountDto | null>(null);

  // Sinkronkan tagihan terpilih ke tagihan belum terverifikasi pertama
  useEffect(() => {
    if (unverifiedPayments.length === 0) {
      setSelectedPaymentUuid('');
      return;
    }
    const stillValid = unverifiedPayments.some((p) => p.paymentUuid === selectedPaymentUuid);
    if (!stillValid) {
      setSelectedPaymentUuid(unverifiedPayments[0]!.paymentUuid);
    }
  }, [selectedPaymentUuid, unverifiedPayments]);

  const activePayment = useMemo(
    () =>
      unverifiedPayments.find((p) => p.paymentUuid === selectedPaymentUuid) ??
      unverifiedPayments[0] ??
      null,
    [selectedPaymentUuid, unverifiedPayments]
  );

  // Sinkronkan tab metode bayar aktif
  useEffect(() => {
    if (sortedAccounts.length === 0) {
      setActiveAccountId(null);
      return;
    }
    if (activeAccountId !== null && sortedAccounts.some((acc) => acc.id === activeAccountId)) {
      return;
    }
    if (activePayment?.paymentAccountId) {
      const matched = sortedAccounts.find((acc) => acc.id === activePayment.paymentAccountId);
      if (matched) {
        setActiveAccountId(matched.id);
        return;
      }
    }
    setActiveAccountId(sortedAccounts[0]!.id);
  }, [activeAccountId, activePayment?.paymentAccountId, sortedAccounts]);

  // Bersihkan preview saat upload selesai / proofUploadedAt berubah
  const activeProofTimestamp = activePayment?.proofUploadedAt ?? null;
  useEffect(() => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setLocalError(null);
    setShowReupload(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [activeProofTimestamp, activePayment?.paymentUuid]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (productionStatus === PRODUCTION_STATUS.CANCELLED) {
    return null;
  }

  const activeAccount = sortedAccounts.find((acc) => acc.id === activeAccountId) ?? null;

  function validateAndApplyFile(file: File | null) {
    setLocalError(null);
    onClearUploadError();
    if (!file) {
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }
    if (!PROOF_ALLOWED_TYPES.has(file.type)) {
      setLocalError(t('order.pay.fileFormatError'));
      return;
    }
    if (file.size > PROOF_MAX_BYTES) {
      setLocalError(t('order.pay.fileSizeError'));
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    validateAndApplyFile(file);
    if (!file && fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragging) setIsDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    if (file) {
      validateAndApplyFile(file);
    }
  }

  function handleClearFile() {
    setSelectedFile(null);
    setPreviewUrl(null);
    setLocalError(null);
    onClearUploadError();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);
    onClearUploadError();

    if (!activePayment) {
      setLocalError(t('order.pay.noStageError'));
      return;
    }
    if (!selectedFile) {
      setLocalError(t('order.pay.noFileError'));
      return;
    }

    onSubmitProof({
      paymentUuid: activePayment.paymentUuid,
      paymentMethod: activeAccount?.method ?? PAYMENT_METHOD.BANK_TRANSFER,
      paymentAccountId: activeAccount?.id ?? null,
      file: selectedFile,
    });
  }

  function renderStageListFooter() {
    if (payments.length <= 1) return null;
    return (
      <div className="mt-6 border-t border-line pt-5">
        <p className="mb-3 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
          {t('order.pay.stageListHeading')}
        </p>
        <div className="divide-y divide-line rounded-sm border border-line bg-parchment/70">
          {payments.map((payment) => {
            const stageLabel = getLocalizedPaymentStageLabel(
              payment.paymentStage,
              dpPercentSnapshot,
              shippingCost,
              locale
            );
            return (
              <div
                key={payment.paymentUuid}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-semibold text-ink">{stageLabel}</span>
                  <PaymentBadge
                    status={payment.status}
                    proofImagePath={payment.hasProof ? 'uploaded' : null}
                    locale={locale}
                  />
                </div>
                <div className="flex items-center gap-3">
                  {payment.proofImageUrl ? (
                    <a
                      href={payment.proofImageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-ink underline underline-offset-4 hover:text-crimson"
                    >
                      {t('order.pay.viewProof')}
                    </a>
                  ) : null}
                  <span className="tabular-price font-semibold text-ink">
                    {formatRupiah(payment.amount)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // State 1: Seluruh tagihan sudah terverifikasi
  if (unverifiedPayments.length === 0 || !activePayment) {
    return (
      <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
        <div className="flex items-start gap-3 rounded-sm border border-emerald-200 bg-emerald-50 p-4 text-status-ok">
          <CheckCircle2
            size={20}
            strokeWidth={1.75}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-base font-semibold text-ink">
              {t('order.pay.paidTitle')}
            </h2>
            <p className="text-xs leading-relaxed text-ink-muted">{t('order.pay.paidDesc')}</p>
          </div>
        </div>

        {payments.length > 0 ? (
          <div className="mt-4 divide-y divide-line rounded-sm border border-line bg-parchment/60">
            {payments.map((payment) => {
              const stageLabel = getLocalizedPaymentStageLabel(
                payment.paymentStage,
                dpPercentSnapshot,
                shippingCost,
                locale
              );
              return (
                <div
                  key={payment.paymentUuid}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display font-semibold text-ink">{stageLabel}</span>
                      <PaymentBadge
                        status={payment.status}
                        proofImagePath={payment.hasProof ? 'uploaded' : null}
                        locale={locale}
                      />
                    </div>
                    {payment.verifiedAt ? (
                      <p className="tabular-price text-[11px] text-status-ok">
                        {t('order.pay.verifiedAt', {
                          date: formatLocalizedWibDateTime(payment.verifiedAt, locale),
                        })}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-3">
                    {payment.proofImageUrl ? (
                      <a
                        href={payment.proofImageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-ink underline underline-offset-4 hover:text-crimson"
                      >
                        {t('order.pay.viewProof')}
                      </a>
                    ) : null}
                    <span className="tabular-price text-sm font-bold text-ink">
                      {formatRupiah(payment.amount)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>
    );
  }

  const activeStageLabel = getLocalizedPaymentStageLabel(
    activePayment.paymentStage,
    dpPercentSnapshot,
    shippingCost,
    locale
  );

  // State 2A: Bukti sudah diunggah dan berstatus PENDING (menunggu verifikasi admin)
  const isPendingVerification =
    activePayment.status === PAYMENT_STATUS.PENDING && activePayment.hasProof && !showReupload;

  if (isPendingVerification) {
    return (
      <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div className="space-y-1">
            <p className="eyebrow">{t('order.pay.eyebrow')}</p>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">{activeStageLabel}</h2>
              <PaymentBadge
                status={activePayment.status}
                proofImagePath="uploaded"
                locale={locale}
              />
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[11px] uppercase tracking-[0.12em] text-ink-muted">
              {t('order.pay.amountDue')}
            </p>
            <p className="tabular-price text-xl font-bold text-ink">
              {formatRupiah(activePayment.amount)}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-4 rounded-sm border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            {activePayment.proofImageUrl ? (
              <a
                href={activePayment.proofImageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-16 w-16 shrink-0 overflow-hidden rounded-sm border border-line bg-stone"
              >
                <img
                  src={activePayment.proofImageUrl}
                  alt={activeStageLabel}
                  className="h-full w-full object-cover"
                />
              </a>
            ) : (
              <Clock
                size={20}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-status-warn"
                aria-hidden="true"
              />
            )}

            <div className="min-w-0 space-y-1">
              <p className="font-display text-sm font-semibold text-ink">
                {t('order.pay.awaitingVerificationTitle')}
              </p>
              <p className="text-xs leading-relaxed text-ink-muted">
                {t('order.pay.awaitingVerificationDesc')}
              </p>
              {activePayment.proofUploadedAt ? (
                <p className="tabular-price text-[11px] text-ink-muted">
                  {t('order.pay.proofUploadedAt', {
                    date: formatLocalizedWibDateTime(activePayment.proofUploadedAt, locale),
                  })}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {activePayment.proofImageUrl ? (
              <a
                href={activePayment.proofImageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary px-3.5 py-2 text-xs"
              >
                {t('order.pay.viewProof')}
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => setShowReupload(true)}
              className="btn-secondary px-3.5 py-2 text-xs"
            >
              {t('order.pay.reuploadToggle')}
            </button>
          </div>
        </div>

        {renderStageListFooter()}
      </section>
    );
  }

  const displayError = localError ?? uploadError;
  const activeInstructions = activeAccount
    ? localizePaymentInstructions(activeAccount.instructions, activeAccount.method, locale)
    : null;

  // State 2B: Kartu Aksi Pembayaran Terpadu (Segmented Tabs + 2 Kolom Above-the-Fold)
  return (
    <>
      <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0 space-y-1">
            <p className="eyebrow">{t('order.pay.eyebrow')}</p>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                {t('order.pay.title')} Â· {activeStageLabel}
              </h2>
              <PaymentBadge
                status={activePayment.status}
                proofImagePath={activePayment.hasProof ? 'uploaded' : null}
                locale={locale}
              />
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-[11px] uppercase tracking-[0.12em] text-ink-muted">
              {t('order.pay.amountDue')}
            </p>
            <p className="tabular-price text-xl font-bold text-ink">
              {formatRupiah(activePayment.amount)}
            </p>
          </div>
        </div>

        {unverifiedPayments.length > 1 ? (
          <div className="mt-4">
            <label
              htmlFor="order-payment-stage-select"
              className="block text-xs font-semibold text-ink"
            >
              {t('order.pay.stageSelect')}
            </label>
            <select
              id="order-payment-stage-select"
              value={activePayment.paymentUuid}
              onChange={(event) => setSelectedPaymentUuid(event.target.value)}
              className="input-sharp mt-1.5"
            >
              {unverifiedPayments.map((payment) => (
                <option key={payment.paymentUuid} value={payment.paymentUuid}>
                  {getLocalizedPaymentStageLabel(
                    payment.paymentStage,
                    dpPercentSnapshot,
                    shippingCost,
                    locale
                  )}{' '}
                  â€” {formatRupiah(payment.amount)}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {paymentDeadlineAt ? (
          <div className="mt-4">
            <PaymentDeadlineCountdown deadlineAt={paymentDeadlineAt} variant="banner" />
          </div>
        ) : null}

        {activePayment.status === PAYMENT_STATUS.REJECTED ? (
          <div
            role="alert"
            className="mt-4 flex flex-col gap-3 rounded-sm border border-crimson/40 bg-crimson-soft px-4 py-3.5 text-xs text-crimson sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                size={16}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-crimson">
                  {pick('Bukti Pembayaran Ditolak Admin', 'Payment Proof Rejected by Admin')}
                </p>
                <p className="text-ink">
                  <span className="font-semibold">{pick('Alasan:', 'Reason:')}</span>{' '}
                  {activePayment.rejectionReason?.trim() ||
                    pick(
                      'Bukti transfer tidak terbaca atau nominal belum sesuai.',
                      'Transfer proof is unreadable or the amount does not match.'
                    )}
                </p>
                <p className="text-ink-muted">{t('order.pay.rejectedHint')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-crimson shrink-0 px-3.5 py-2 text-xs"
            >
              {pick('Upload Ulang Bukti Bayar', 'Re-upload Payment Proof')}
            </button>
          </div>
        ) : null}

        {/* Segmented Tabs Metode Pembayaran */}
        {sortedAccounts.length > 0 ? (
          <div className="mt-5">
            <div
              role="tablist"
              aria-label={t('order.pay.title')}
              className="inline-flex max-w-full flex-nowrap gap-1 overflow-x-auto rounded-sm border border-line bg-parchment p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {sortedAccounts.map((acc) => {
                const isSelected = activeAccount?.id === acc.id;
                const tabLabel =
                  acc.method === PAYMENT_METHOD.QRIS
                    ? qrisCount > 1
                      ? `QRIS Â· ${acc.providerName}`
                      : t('order.pay.qrisTab')
                    : t('order.pay.transferTab', { provider: acc.providerName });

                return (
                  <button
                    key={acc.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveAccountId(acc.id)}
                    className={`relative inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-sm px-3.5 py-2 font-display text-xs font-semibold tracking-[0.04em] transition-colors duration-[180ms] focus-visible:ring-1 focus-visible:ring-ink ${
                      isSelected ? 'text-white' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {isSelected ? (
                      <motion.span
                        layoutId="payment-method-tab"
                        transition={TAB_SPRING}
                        className="absolute inset-0 rounded-sm bg-ink"
                      />
                    ) : null}
                    <span className="relative z-10 whitespace-nowrap">{tabLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Tata Letak 2 Kolom Terpadu */}
        <form onSubmit={handleFormSubmit} className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Kolom Kiri: Detail Metode Pembayaran Terpilih */}
          <div className="flex flex-col justify-between rounded-sm border border-line bg-parchment p-5">
            {!activeAccount ? (
              <p className="text-xs leading-relaxed text-ink-muted">{t('order.pay.noAccounts')}</p>
            ) : activeAccount.method === PAYMENT_METHOD.QRIS ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                      QRIS Â· {activeAccount.providerName}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">
                      {activeAccount.accountHolder}
                    </p>
                  </div>
                  <QrCode
                    size={18}
                    strokeWidth={1.5}
                    className="shrink-0 text-ink"
                    aria-hidden="true"
                  />
                </div>

                {activeAccount.qrImageUrl ? (
                  <div className="flex flex-col items-center rounded-sm border border-line bg-surface p-4">
                    <img
                      src={activeAccount.qrImageUrl}
                      alt={`QRIS ${activeAccount.providerName}`}
                      className="h-44 w-44 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setQrisModalAccount(activeAccount)}
                      className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-sm border border-line bg-parchment px-3.5 text-xs font-semibold text-ink transition-colors duration-[180ms] hover:border-ink"
                    >
                      <Maximize2 size={13} strokeWidth={1.5} aria-hidden="true" />
                      <span>{t('order.pay.enlargeQris')}</span>
                    </button>
                  </div>
                ) : null}

                <p className="text-xs leading-relaxed text-ink-muted">
                  {activeInstructions ?? t('order.pay.qrisScanHint')}
                </p>
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div>
                    <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                      {t('order.pay.transferTab', { provider: activeAccount.providerName })}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">{t('order.pay.accountNumber')}</p>
                    <p className="tabular-price mt-0.5 break-all font-sans text-2xl font-bold tracking-wider text-ink">
                      {activeAccount.accountNumber ?? 'â€”'}
                    </p>
                  </div>

                  <div className="border-t border-line pt-3">
                    <p className="text-xs text-ink-muted">{t('order.pay.accountHolder')}</p>
                    <p className="mt-0.5 font-display text-sm font-semibold text-ink">
                      {activeAccount.accountHolder}
                    </p>
                  </div>

                  {activeInstructions ? (
                    <p className="text-xs leading-relaxed text-ink-muted">{activeInstructions}</p>
                  ) : null}
                </div>

                {activeAccount.accountNumber ? (
                  <button
                    type="button"
                    onClick={() =>
                      onCopy(
                        activeAccount.accountNumber ?? '',
                        t('order.pay.copiedAccount', { provider: activeAccount.providerName })
                      )
                    }
                    className="btn-secondary w-full gap-2 px-4 text-xs"
                  >
                    <Copy size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>{t('order.pay.copyAccount')}</span>
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {/* Kolom Kanan: Dropzone Drag-and-Drop Bukti Transfer + CTA Crimson */}
          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                id="order-proof-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />

              {previewUrl && selectedFile ? (
                <div className="rounded-sm border border-line bg-parchment p-4">
                  <div className="flex items-start gap-3">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-sm border border-line bg-stone">
                      <img
                        src={previewUrl}
                        alt={selectedFile.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-xs font-semibold text-ink">{selectedFile.name}</p>
                      <p className="tabular-price font-sans text-[11px] text-ink-muted">
                        {Math.max(1, Math.round(selectedFile.size / 1024))} KB
                      </p>
                      <button
                        type="button"
                        onClick={handleClearFile}
                        className="mt-1 inline-flex min-h-[32px] items-center gap-1 rounded-sm border border-line bg-surface px-2.5 text-[11px] font-semibold text-ink transition-colors hover:border-ink"
                      >
                        <X size={12} strokeWidth={1.5} aria-hidden="true" />
                        <span>{t('order.pay.changeFile')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex min-h-[188px] cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed p-5 text-center transition-colors duration-[180ms] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
                    isDragging
                      ? 'border-crimson bg-crimson-soft/70'
                      : 'border-line-strong bg-parchment/70 hover:border-ink hover:bg-parchment'
                  }`}
                >
                  <Upload
                    size={22}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className={`mb-2.5 ${isDragging ? 'text-crimson' : 'text-ink-muted'}`}
                  />
                  <p className="font-display text-xs font-semibold text-ink sm:text-sm">
                    {t('order.pay.dropzoneTitle')}
                  </p>
                  <p className="mt-1 text-xs font-medium text-crimson underline underline-offset-4">
                    {t('order.pay.dropzoneBrowse')}
                  </p>
                  <p className="mt-2 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    {t('order.pay.dropzoneSpec')}
                  </p>
                </div>
              )}

              {displayError ? (
                <div
                  role="alert"
                  className="rounded-sm border border-crimson/30 bg-crimson-soft px-3.5 py-2.5 text-xs text-crimson"
                >
                  {displayError}
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <button
                type="submit"
                disabled={isUploading || !selectedFile}
                className="btn-crimson w-full gap-2"
              >
                <Upload size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {isUploading
                    ? t('order.pay.submittingBtn')
                    : activePayment.status === PAYMENT_STATUS.REJECTED
                      ? pick('Upload Ulang Bukti Bayar', 'Re-upload Payment Proof')
                      : t('order.pay.submitBtn')}
                </span>
              </button>

              {showReupload ? (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => setShowReupload(false)}
                  className="btn-secondary w-full text-xs"
                >
                  {t('order.pay.cancelReupload')}
                </button>
              ) : null}
            </div>
          </div>
        </form>

        {renderStageListFooter()}
      </section>

      {/* Lightbox QRIS */}
      <Modal
        open={qrisModalAccount !== null}
        onClose={() => setQrisModalAccount(null)}
        title={qrisModalAccount ? `QRIS Â· ${qrisModalAccount.providerName}` : 'QRIS'}
        description={qrisModalAccount?.accountHolder}
        size="sm"
      >
        {qrisModalAccount?.qrImageUrl ? (
          <div className="flex flex-col items-center gap-4">
            <div className="rounded-sm border border-line bg-surface p-4">
              <img
                src={qrisModalAccount.qrImageUrl}
                alt={`QRIS ${qrisModalAccount.providerName}`}
                className="h-72 w-72 object-contain"
              />
            </div>
            <p className="text-center text-xs text-ink-muted">{t('order.pay.qrisScanHint')}</p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
