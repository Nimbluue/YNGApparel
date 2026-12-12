import {
  PAYMENT_SCHEME,
  estimateProductionLeadTime,
  type PaymentScheme,
  type PricingQuoteResponseDto,
  type PublicCatalogConfigDto,
} from '@yng/shared';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { formatRupiah } from '../../utils/formatRupiah';
import { getLocalizedPaymentSchemeLabel } from '../../utils/localizedLabels';
import type { LocalPricingEstimate } from '../../utils/pricing';

interface PriceSummaryProps {
  modelName: string | null;
  fabricName: string | null;
  colorSummary: string | null;
  printSpotsCount: number;
  localEstimate: LocalPricingEstimate;
  serverQuote: PricingQuoteResponseDto | null;
  isQuotePending: boolean;
  quoteError: string | null;
  isReadyForServerQuote: boolean;
  config: PublicCatalogConfigDto;
  selectedPaymentScheme: PaymentScheme;
  onChangePaymentScheme: (scheme: PaymentScheme) => void;
  isGuest: boolean;
  isSubmittingCart?: boolean;
  submitCartLabel?: string;
  onAddToCart: () => void;
  onAskWhatsApp: () => void;
  layout?: 'sidebar' | 'inline';
}

export function PriceSummary({
  modelName,
  fabricName,
  colorSummary,
  printSpotsCount,
  localEstimate,
  serverQuote,
  isQuotePending,
  quoteError,
  isReadyForServerQuote,
  config,
  selectedPaymentScheme,
  onChangePaymentScheme,
  isGuest,
  isSubmittingCart = false,
  submitCartLabel,
  onAddToCart,
  onAskWhatsApp,
  layout = 'sidebar',
}: PriceSummaryProps) {
  const { locale, pick } = useLanguage();
  const [mobileExpanded, setMobileExpanded] = useState(false);

  useBodyScrollLock(mobileExpanded);

  const serverItem = serverQuote?.items[0] ?? null;
  const activeDpMinQty = serverQuote?.dpMinQty ?? config.dpMinQty;
  const activeDpPercent = serverQuote?.dpPercent ?? config.dpPercent;
  const activeTotalQty = serverQuote?.totalQty ?? localEstimate.totalQty;
  const activeSubtotal = serverQuote?.subtotalAmount ?? localEstimate.subtotalAmount;
  const activeDpEligible = serverQuote?.dpEligible ?? localEstimate.dpEligible;
  const activeDpAmount = serverQuote?.dpAmount ?? localEstimate.dpAmount;
  const activeSettlementAmount = serverQuote?.settlementAmount ?? localEstimate.settlementAmount;
  const dynamicLeadTime = estimateProductionLeadTime(Math.max(1, activeTotalQty));

  const effectiveScheme: PaymentScheme = activeDpEligible
    ? selectedPaymentScheme
    : PAYMENT_SCHEME.FULL;

  const fullLabel = getLocalizedPaymentSchemeLabel(PAYMENT_SCHEME.FULL, null, locale);
  const dpLabel = getLocalizedPaymentSchemeLabel(PAYMENT_SCHEME.DP, activeDpPercent, locale);
  const initialPayAmount = effectiveScheme === PAYMENT_SCHEME.DP ? activeDpAmount : activeSubtotal;
  const missingForDp = Math.max(0, activeDpMinQty - activeTotalQty);

  const sizeRows = serverItem?.sizes ?? localEstimate.sizeBreakdowns;
  const basePrice = serverItem?.basePrice ?? localEstimate.basePrice;
  const fabricAdditionalPrice =
    serverItem?.fabricAdditionalPrice ?? localEstimate.fabricAdditionalPrice;
  const printSpotsTotal = serverItem?.printSpotsTotal ?? localEstimate.printSpotsTotal;
  const hasUnavailable = localEstimate.unavailableErrors.length > 0;
  const isMatrixMode =
    localEstimate.usedMatrix || sizeRows.some((r) => r.pricingTier && r.pricingTier !== 'MODULAR');
  const isWholesaleTier =
    localEstimate.activeTier === 'WHOLESALE_12' ||
    sizeRows.some((r) => r.pricingTier === 'WHOLESALE_12');

  const summaryBody = (
    <div className="space-y-5">
      <div className="border-b border-white/10 pb-4">
        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
          {pick('Ringkasan Harga', 'Price Summary')}
        </p>
        <h2 className="mt-1 font-display text-lg font-semibold text-[#F5F3EF]">
          {modelName ?? pick('Belum pilih model', 'No model selected')}
        </h2>
      </div>

      <dl className="space-y-2.5 text-sm">
        <div className="flex items-start justify-between gap-3">
          <dt className="text-neutral-400">{pick('Bahan', 'Fabric')}</dt>
          <dd className="text-right font-medium text-[#F5F3EF]">{fabricName ?? '—'}</dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="text-neutral-400">{pick('Warna', 'Color')}</dt>
          <dd className="text-right font-medium text-[#F5F3EF]">{colorSummary ?? '—'}</dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="text-neutral-400">{pick('Desain Sablon', 'Print Design')}</dt>
          <dd className="text-right font-medium text-[#F5F3EF]">
            {printSpotsCount > 0 ? (
              <>
                <span className="tabular-price">{printSpotsCount}</span> {pick('desain', 'prints')}
              </>
            ) : (
              pick('Polos', 'Plain')
            )}
          </dd>
        </div>
      </dl>

      <div className="space-y-2 rounded-sm border border-white/10 bg-obsidian-elevated p-4 text-xs">
        {isMatrixMode ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-400">
                {pick('Skema Harga Matriks', 'Matrix Pricing Tier')}
              </span>
              <span
                className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${
                  isWholesaleTier
                    ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/20 bg-white/10 text-white'
                }`}
              >
                {isWholesaleTier
                  ? pick('Grosir 12+ Pcs Aktif', 'Wholesale 12+ Pcs Active')
                  : pick('Harga Matriks Resmi YNG', 'Official YNG Matrix Price')}
              </span>
            </div>
            {printSpotsTotal > 0 ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-400">
                  {pick('Sablon tambahan (titik ke-2 dst.)', 'Extra print spots')}
                </span>
                <span className="tabular-price font-medium text-[#F5F3EF]">
                  +{formatRupiah(printSpotsTotal)} / pcs
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-400">
                {pick('Harga dasar model', 'Model base price')}
              </span>
              <span className="tabular-price font-medium text-[#F5F3EF]">
                {formatRupiah(basePrice)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-400">{pick('Tambahan bahan', 'Fabric surcharge')}</span>
              <span className="tabular-price font-medium text-[#F5F3EF]">
                {formatRupiah(fabricAdditionalPrice)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-400">
                {pick('Total sablon / pcs', 'Print total / pc')}
              </span>
              <span className="tabular-price font-medium text-[#F5F3EF]">
                {formatRupiah(printSpotsTotal)}
              </span>
            </div>
          </>
        )}

        {sizeRows.length > 0 ? (
          <div className="mt-2 space-y-1.5 border-t border-white/10 pt-2.5">
            {sizeRows.map((row) => (
              <div key={row.sizeId} className="flex items-center justify-between gap-2">
                <span className="text-neutral-200">
                  <span className="font-sans">{row.sizeCode}</span> ×{' '}
                  <span className="tabular-price">{row.qty}</span> pcs{' '}
                  {isMatrixMode ? (
                    <span className="text-neutral-400">
                      (@ <span className="tabular-price">{formatRupiah(row.unitPrice)}</span>)
                    </span>
                  ) : row.extraCharge > 0 ? (
                    <span className="text-neutral-400">
                      (<span className="tabular-price">+{formatRupiah(row.extraCharge)}</span>)
                    </span>
                  ) : null}
                </span>
                <span className="tabular-price font-semibold text-[#F5F3EF]">
                  {formatRupiah(row.lineTotal)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="border-t border-white/10 pt-2.5 text-neutral-400">
            {pick(
              'Isi jumlah ukuran untuk melihat rincian per ukuran.',
              'Enter size quantities to view per-size breakdown.'
            )}
          </p>
        )}
      </div>

      {hasUnavailable ? (
        <div
          role="alert"
          className="space-y-1 rounded-sm border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200"
        >
          {localEstimate.unavailableErrors.map((errMsg) => (
            <p key={errMsg}>{errMsg}</p>
          ))}
        </div>
      ) : null}

      {/* Dynamic DP Gatekeeper */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-xs font-semibold text-[#F5F3EF]">
            {pick('Skema Pembayaran', 'Payment Scheme')}
          </span>
          <span className="text-xs text-neutral-400">
            {pick('Min. DP', 'Min. Deposit')}{' '}
            <span className="tabular-price font-medium text-white">{activeDpMinQty} pcs</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangePaymentScheme(PAYMENT_SCHEME.FULL)}
            aria-pressed={effectiveScheme === PAYMENT_SCHEME.FULL}
            className={`flex min-h-touch flex-col items-start justify-center rounded-sm border px-3 py-2.5 text-left transition-colors duration-[180ms] ${
              effectiveScheme === PAYMENT_SCHEME.FULL
                ? 'border-white bg-white text-ink'
                : 'border-white/15 bg-obsidian-elevated text-neutral-200 hover:border-white/40 hover:text-white'
            }`}
          >
            <span className="text-xs font-semibold">{fullLabel}</span>
            <span
              className={`tabular-price text-[11px] ${
                effectiveScheme === PAYMENT_SCHEME.FULL ? 'text-ink-muted' : 'text-neutral-400'
              }`}
            >
              {formatRupiah(activeSubtotal)}
            </span>
          </button>

          <button
            type="button"
            disabled={!activeDpEligible}
            onClick={() => onChangePaymentScheme(PAYMENT_SCHEME.DP)}
            aria-pressed={effectiveScheme === PAYMENT_SCHEME.DP}
            className={`flex min-h-touch flex-col items-start justify-center rounded-sm border px-3 py-2.5 text-left transition-colors duration-[180ms] disabled:cursor-not-allowed disabled:opacity-45 ${
              effectiveScheme === PAYMENT_SCHEME.DP
                ? 'border-white bg-white text-ink'
                : 'border-white/15 bg-obsidian-elevated text-neutral-200 hover:border-white/40 hover:text-white'
            }`}
          >
            <span className="text-xs font-semibold">{dpLabel}</span>
            <span
              className={`tabular-price text-[11px] ${
                effectiveScheme === PAYMENT_SCHEME.DP ? 'text-ink-muted' : 'text-neutral-400'
              }`}
            >
              {formatRupiah(activeDpAmount)}
            </span>
          </button>
        </div>

        {!activeDpEligible ? (
          <p className="rounded-sm border border-white/10 bg-obsidian-elevated px-3 py-2 text-xs text-neutral-300">
            {pick(
              <>
                Skema {dpLabel} terkunci. Tambah{' '}
                <strong className="tabular-price text-white">{missingForDp} pcs</strong> lagi (total
                minimal <span className="tabular-price">{activeDpMinQty} pcs</span>) untuk membuka
                opsi DP.
              </>,
              <>
                {dpLabel} is locked. Add{' '}
                <strong className="tabular-price text-white">{missingForDp} more pcs</strong>{' '}
                (minimum <span className="tabular-price">{activeDpMinQty} pcs</span>) to unlock
                deposit.
              </>
            )}
          </p>
        ) : effectiveScheme === PAYMENT_SCHEME.DP ? (
          <p className="rounded-sm border border-white/10 bg-obsidian-elevated px-3 py-2 text-xs text-neutral-200">
            {pick(
              <>
                Bayar awal{' '}
                <strong className="tabular-price text-white">{formatRupiah(activeDpAmount)}</strong>
                , sisa pelunasan{' '}
                <strong className="tabular-price text-white">
                  {formatRupiah(activeSettlementAmount)}
                </strong>{' '}
                (+ ongkir bila kirim) setelah QC.
              </>,
              <>
                Initial payment{' '}
                <strong className="tabular-price text-white">{formatRupiah(activeDpAmount)}</strong>
                , balance{' '}
                <strong className="tabular-price text-white">
                  {formatRupiah(activeSettlementAmount)}
                </strong>{' '}
                (+ shipping if delivered) after QC.
              </>
            )}
          </p>
        ) : (
          <p className="text-xs text-neutral-400">
            {pick(
              <>
                Opsi {dpLabel} sudah terbuka untuk jumlah{' '}
                <span className="tabular-price font-medium text-white">{activeTotalQty} pcs</span>.
              </>,
              <>
                {dpLabel} option is unlocked for{' '}
                <span className="tabular-price font-medium text-white">{activeTotalQty} pcs</span>.
              </>
            )}
          </p>
        )}
      </div>

      {quoteError ? (
        <p
          role="alert"
          className="rounded-sm border border-crimson/50 bg-crimson/20 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
        >
          {quoteError}
        </p>
      ) : !isReadyForServerQuote ? (
        <p className="rounded-sm border border-white/10 bg-obsidian-elevated px-3.5 py-2.5 text-xs text-neutral-300">
          {pick(
            'Lengkapi bahan, warna, ukuran, dan desain untuk melihat total akhir.',
            'Complete fabric, color, sizes, and print options to see final total.'
          )}
        </p>
      ) : null}

      <div className="space-y-2 border-t border-white/10 pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-neutral-300">
            {pick('Total', 'Total')} (
            <span className="tabular-price text-white">{activeTotalQty} pcs</span>)
          </span>
          <span
            className={`tabular-price text-2xl font-bold tracking-tight text-white transition-opacity sm:text-[26px] ${
              isQuotePending ? 'opacity-65' : ''
            }`}
          >
            {formatRupiah(activeSubtotal)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-neutral-400">
            {pick('Tagihan awal', 'Initial bill')} ({effectiveScheme === 'DP' ? dpLabel : fullLabel}
            )
          </span>
          <span className="tabular-price font-semibold text-[#F5F3EF]">
            {formatRupiah(initialPayAmount)}
          </span>
        </div>
        <p className="text-[11px] text-neutral-400">
          {pick(
            `Belum termasuk ongkos kirim (diinput/dihitung saat checkout) · Estimasi produksi: ${dynamicLeadTime.minWorkdays}–${dynamicLeadTime.maxWorkdays} hari kerja`,
            `Shipping fee calculated at checkout · Estimated production: ${dynamicLeadTime.minWorkdays}–${dynamicLeadTime.maxWorkdays} business days`
          )}
        </p>
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={onAddToCart}
          disabled={isSubmittingCart || hasUnavailable}
          className="btn-crimson w-full disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isSubmittingCart
            ? pick('Menyimpan...', 'Saving...')
            : (submitCartLabel ??
              (isGuest
                ? pick('Tambah ke Keranjang (Masuk)', 'Add to Cart (Sign In)')
                : pick('Tambah ke Keranjang', 'Add to Cart')))}
        </button>

        <button
          type="button"
          onClick={onAskWhatsApp}
          className="inline-flex min-h-touch w-full items-center justify-center rounded-sm border border-white/25 bg-transparent px-6 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.14em] text-white transition-all duration-[180ms] hover:border-white/50 hover:bg-white/10 active:scale-[0.985]"
        >
          {pick('Tanya via WhatsApp', 'Ask via WhatsApp')}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {layout === 'inline' ? (
        <section
          aria-label={pick(
            'Ringkasan harga dan skema pembayaran',
            'Price summary and payment scheme'
          )}
          className="rounded-sm border border-white/10 bg-ink p-5 text-white sm:p-6"
        >
          {summaryBody}
        </section>
      ) : (
        /* Desktop sticky sidebar */
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-sm border border-white/10 bg-ink p-6 text-white">
            {summaryBody}
          </div>
        </aside>
      )}

      {/* Mobile expandable bottom drawer */}
      {mobileExpanded && typeof document !== 'undefined'
        ? createPortal(
            <div
              data-lenis-prevent
              className="fixed inset-0 z-[999] flex items-end bg-black/60 backdrop-blur-[2px] lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label={pick('Rincian harga Custom Lab', 'Custom Lab price breakdown')}
              onClick={() => setMobileExpanded(false)}
            >
              <div
                data-lenis-prevent
                onClick={(event) => event.stopPropagation()}
                className="max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border-t border-white/15 bg-ink px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3 text-white shadow-2xl"
              >
                <div
                  className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25"
                  aria-hidden="true"
                />
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="font-display text-sm font-semibold text-white">
                    {pick('Rincian Harga & Estimasi', 'Price & Estimate Breakdown')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setMobileExpanded(false)}
                    className="inline-flex min-h-touch items-center rounded-sm border border-white/25 px-4 text-xs font-semibold text-white transition-colors duration-[180ms] hover:bg-white/10"
                  >
                    {pick('Tutup', 'Close')}
                  </button>
                </div>
                {summaryBody}
              </div>
            </div>,
            document.body
          )
        : null}

      {/* Mobile bottom sticky bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-[#FAF9F6]/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 text-ink backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            className="min-w-0 flex-1 text-left"
          >
            <p className="tabular-nums truncate text-base font-bold text-ink">
              {formatRupiah(activeSubtotal)}
            </p>
            <p className="truncate text-[11px] text-ink-muted">
              <span className="tabular-nums font-semibold text-ink">{activeTotalQty} pcs</span>
              {' · '}
              <span className="underline decoration-black/30 underline-offset-2">
                {mobileExpanded
                  ? pick('Tutup rincian', 'Hide details')
                  : pick('Lihat rincian', 'View details')}
              </span>
            </p>
          </button>

          <button
            type="button"
            onClick={onAddToCart}
            disabled={isSubmittingCart || hasUnavailable}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-sm bg-ink px-5 text-xs font-semibold text-white transition-all duration-[180ms] hover:bg-neutral-800 active:scale-[0.985] disabled:opacity-45"
          >
            {isSubmittingCart
              ? pick('Menyimpan...', 'Saving...')
              : isGuest
                ? pick('Masuk', 'Sign In')
                : submitCartLabel
                  ? pick('Simpan', 'Save')
                  : pick('Tambah ke Keranjang', 'Add to Cart')}
          </button>
        </div>
      </div>
    </>
  );
}
