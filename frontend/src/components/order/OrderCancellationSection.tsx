import {
  CANCEL_REQUEST_STATUS,
  CANCELLATION_ELIGIBILITY,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  type CancellationEligibility,
  type CustomerCancelOrderRequestDto,
  type OrderCancelRequestDto,
  type OrderPaymentDto,
  type ProductionStatus,
} from '@yng/shared';
import { AlertCircle, Clock, Lock, MessageCircle, XCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { formatLocalizedWibDateTime } from '../../utils/localizedLabels';
import { buildWaLink } from '../../utils/whatsapp';
import { EditorialButton } from '../ui/EditorialButton';
import { Modal } from '../ui/Modal';

interface OrderCancellationSectionProps {
  orderCode: string;
  productionStatus: ProductionStatus;
  cancellationEligibility: CancellationEligibility;
  cancelRequest: OrderCancelRequestDto;
  payments: readonly OrderPaymentDto[];
  adminWhatsapp: string;
  isSubmitting: boolean;
  onSubmitCancel: (payload: CustomerCancelOrderRequestDto) => Promise<void>;
}

type PresetKey = 'changed_mind' | 'wrong_model' | 'change_qty' | 'other';

export function OrderCancellationSection({
  orderCode,
  productionStatus,
  cancellationEligibility,
  cancelRequest,
  payments,
  adminWhatsapp,
  isSubmitting,
  onSubmitCancel,
}: OrderCancellationSectionProps) {
  const { locale, t } = useLanguage();

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<PresetKey>('changed_mind');
  const [customReason, setCustomReason] = useState('');
  const [refundBank, setRefundBank] = useState('');
  const [refundAccount, setRefundAccount] = useState('');
  const [refundHolder, setRefundHolder] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (
    productionStatus === PRODUCTION_STATUS.CANCELLED ||
    productionStatus === PRODUCTION_STATUS.COMPLETED
  ) {
    return null;
  }

  const hasVerifiedPayment = payments.some((p) => p.status === PAYMENT_STATUS.VERIFIED);

  const presetOptions: ReadonlyArray<{ key: PresetKey; label: string }> = [
    { key: 'changed_mind', label: t('cancel.presetChangedMind') },
    { key: 'wrong_model', label: t('cancel.presetWrongModelOrSize') },
    { key: 'change_qty', label: t('cancel.presetChangeQty') },
    { key: 'other', label: t('cancel.presetOther') },
  ];

  function openCancelModal() {
    setSelectedPreset('changed_mind');
    setCustomReason('');
    setRefundBank('');
    setRefundAccount('');
    setRefundHolder('');
    setFormError(null);
    setModalOpen(true);
  }

  function resolveComposedReason(): string {
    const trimmedCustom = customReason.trim();
    if (selectedPreset === 'other') {
      return trimmedCustom;
    }
    const presetLabel = presetOptions.find((p) => p.key === selectedPreset)?.label ?? '';
    return trimmedCustom ? `${presetLabel} — ${trimmedCustom}` : presetLabel;
  }

  function resolveComposedRefundInfo(): string | null {
    const bank = refundBank.trim();
    const account = refundAccount.trim();
    const holder = refundHolder.trim();
    if (!bank && !account && !holder) {
      return null;
    }
    return [bank, account, holder ? `a.n. ${holder}` : ''].filter(Boolean).join(' · ');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const reason = resolveComposedReason();
    if (reason.length < 5) {
      setFormError(t('cancel.reasonMinError'));
      return;
    }

    const isRequestMode = cancellationEligibility === CANCELLATION_ELIGIBILITY.REQUEST;
    const bank = refundBank.trim();
    const account = refundAccount.trim();
    const holder = refundHolder.trim();
    const hasPartialRefund = Boolean(bank || account || holder);

    if (
      isRequestMode &&
      ((hasVerifiedPayment && (!bank || !account || !holder)) ||
        (hasPartialRefund && (!bank || !account || !holder)))
    ) {
      setFormError(t('cancel.refundRequiredError'));
      return;
    }

    try {
      await onSubmitCancel({
        reason,
        refundInfo: isRequestMode ? resolveComposedRefundInfo() : null,
      });
      setModalOpen(false);
    } catch {
      // Error toast ditangani oleh mutation caller
    }
  }

  // Status PENDING: pengajuan sudah masuk & menunggu review admin
  if (cancelRequest.status === CANCEL_REQUEST_STATUS.PENDING) {
    return (
      <section className="rounded-sm border border-amber-300 bg-amber-50/60 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Clock
            size={18}
            strokeWidth={1.5}
            className="mt-0.5 shrink-0 text-status-warn"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="eyebrow text-status-warn">{t('cancel.eyebrow')}</p>
            <h2 className="font-display text-base font-semibold text-ink">
              {t('cancel.titlePending')}
            </h2>
            <p className="text-xs leading-relaxed text-muted">{t('cancel.pendingDesc')}</p>

            <dl className="space-y-1.5 rounded-sm border border-amber-200 bg-white p-3 text-xs">
              {cancelRequest.reason ? (
                <div>
                  <dt className="text-[11px] text-muted">{t('cancel.pendingReasonLabel')}</dt>
                  <dd className="mt-0.5 font-medium text-ink">{cancelRequest.reason}</dd>
                </div>
              ) : null}
              {cancelRequest.refundInfo ? (
                <div>
                  <dt className="text-[11px] text-muted">{t('cancel.pendingRefundInfoLabel')}</dt>
                  <dd className="mt-0.5 font-mono text-[11px] text-ink">
                    {cancelRequest.refundInfo}
                  </dd>
                </div>
              ) : null}
              {cancelRequest.requestedAt ? (
                <div>
                  <dt className="text-[11px] text-muted">{t('cancel.pendingRequestedAtLabel')}</dt>
                  <dd className="tabular-price mt-0.5 text-ink">
                    {formatLocalizedWibDateTime(cancelRequest.requestedAt, locale)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </div>
      </section>
    );
  }

  // Fase 3: Terkunci (sedang produksi / QC / kirim)
  if (cancellationEligibility === CANCELLATION_ELIGIBILITY.LOCKED) {
    const waHref = adminWhatsapp
      ? buildWaLink(adminWhatsapp, t('cancel.waCancelHelpPrefill', { code: orderCode }))
      : null;

    return (
      <section className="rounded-sm border border-line bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Lock
            size={16}
            strokeWidth={1.5}
            className="mt-0.5 shrink-0 text-muted"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs leading-relaxed text-muted">{t('cancel.lockedDesc')}</p>
            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink underline underline-offset-4 hover:text-neutral-700"
              >
                <MessageCircle size={13} strokeWidth={1.5} aria-hidden="true" />
                <span>{t('cancel.contactAdminWa')}</span>
              </a>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  const isInstant = cancellationEligibility === CANCELLATION_ELIGIBILITY.INSTANT;

  return (
    <>
      <section className="rounded-sm border border-line bg-white p-5 sm:p-6">
        <div className="space-y-3">
          <div>
            <p className="eyebrow">{t('cancel.eyebrow')}</p>
            <h2 className="mt-1 font-display text-base font-semibold text-ink">
              {isInstant ? t('cancel.titleInstant') : t('cancel.titleRequest')}
            </h2>
          </div>

          {cancelRequest.status === CANCEL_REQUEST_STATUS.REJECTED && cancelRequest.adminNote ? (
            <div className="flex items-start gap-2.5 rounded-sm border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs text-status-err">
              <AlertCircle
                size={15}
                strokeWidth={1.5}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold">{t('cancel.rejectedNoticeTitle')}</p>
                <p className="mt-0.5 leading-relaxed">{cancelRequest.adminNote}</p>
              </div>
            </div>
          ) : null}

          <p className="text-xs leading-relaxed text-muted">
            {isInstant
              ? t('cancel.instantDesc')
              : hasVerifiedPayment
                ? t('cancel.requestDescVerified')
                : t('cancel.requestDescPendingProof')}
          </p>

          <button
            type="button"
            onClick={openCancelModal}
            className="inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-sm border border-line-strong bg-surface px-4 font-display text-xs font-semibold uppercase tracking-[0.12em] text-ink transition-colors duration-[180ms] hover:border-crimson hover:bg-crimson-soft hover:text-crimson focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <XCircle size={15} strokeWidth={1.5} aria-hidden="true" />
            <span>{isInstant ? t('cancel.instantBtn') : t('cancel.requestBtn')}</span>
          </button>
        </div>
      </section>

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!isSubmitting) setModalOpen(false);
        }}
        title={
          isInstant
            ? t('cancel.instantModalTitle', { code: orderCode })
            : t('cancel.requestModalTitle', { code: orderCode })
        }
        description={isInstant ? t('cancel.instantModalDesc') : t('cancel.requestModalDesc')}
        size="md"
      >
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink">{t('cancel.presetLabel')}</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {presetOptions.map((preset) => {
                const active = selectedPreset === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset.key);
                      if (formError) setFormError(null);
                    }}
                    className={`min-h-touch rounded-sm border px-3 py-2 text-left text-xs font-medium transition-colors duration-[180ms] ${
                      active
                        ? 'border-ink bg-ink text-white'
                        : 'border-line bg-parchment text-ink hover:border-line-strong'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="customer-cancel-reason"
              className="block text-xs font-semibold text-ink"
            >
              {t('cancel.reasonLabel')}
              {selectedPreset === 'other' ? ' *' : ''}
            </label>
            <textarea
              id="customer-cancel-reason"
              rows={3}
              maxLength={220}
              value={customReason}
              onChange={(event) => {
                setCustomReason(event.target.value);
                if (formError) setFormError(null);
              }}
              placeholder={t('cancel.reasonPlaceholder')}
              className="input-sharp mt-1.5 min-h-[84px] resize-y py-2.5"
            />
          </div>

          {!isInstant ? (
            <div className="space-y-3 rounded-sm border border-line bg-parchment p-4">
              <div>
                <p className="text-xs font-semibold text-ink">
                  {t('cancel.refundSectionTitle')}
                  {hasVerifiedPayment ? ' *' : ''}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                  {hasVerifiedPayment
                    ? t('cancel.refundSectionHintRequired')
                    : t('cancel.refundSectionHintOptional')}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="refund-bank-name"
                    className="block text-[11px] font-semibold text-ink"
                  >
                    {t('cancel.refundBankLabel')}
                  </label>
                  <input
                    id="refund-bank-name"
                    type="text"
                    maxLength={80}
                    value={refundBank}
                    onChange={(event) => {
                      setRefundBank(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={t('cancel.refundBankPlaceholder')}
                    className="input-sharp mt-1"
                  />
                </div>
                <div>
                  <label
                    htmlFor="refund-account-num"
                    className="block text-[11px] font-semibold text-ink"
                  >
                    {t('cancel.refundAccountLabel')}
                  </label>
                  <input
                    id="refund-account-num"
                    type="text"
                    maxLength={80}
                    value={refundAccount}
                    onChange={(event) => {
                      setRefundAccount(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={t('cancel.refundAccountPlaceholder')}
                    className="input-sharp mt-1 font-mono"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="refund-holder-name"
                  className="block text-[11px] font-semibold text-ink"
                >
                  {t('cancel.refundHolderLabel')}
                </label>
                <input
                  id="refund-holder-name"
                  type="text"
                  maxLength={120}
                  value={refundHolder}
                  onChange={(event) => {
                    setRefundHolder(event.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder={t('cancel.refundHolderPlaceholder')}
                  className="input-sharp mt-1"
                />
              </div>
            </div>
          ) : null}

          {formError ? (
            <p role="alert" className="text-xs font-medium text-status-err">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <EditorialButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={isSubmitting}
              onClick={() => setModalOpen(false)}
            >
              {t('cancel.modalClose')}
            </EditorialButton>
            <EditorialButton type="submit" variant="primary" size="sm" loading={isSubmitting}>
              {isInstant
                ? isSubmitting
                  ? t('cancel.instantSubmitting')
                  : t('cancel.instantSubmit')
                : isSubmitting
                  ? t('cancel.requestSubmitting')
                  : t('cancel.requestSubmit')}
            </EditorialButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
