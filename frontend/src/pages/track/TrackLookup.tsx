import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Camera,
  ClipboardCheck,
  Clock,
  CreditCard,
  Layers,
  Truck,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EditorialBackBar } from '../../components/ui/EditorialBackBar';
import { EditorialButton } from '../../components/ui/EditorialButton';
import { IconTooltip } from '../../components/ui/IconTooltip';
import { useLanguage } from '../../context/LanguageContext';
import { ApiClientError } from '../../services/api';
import { catalogQueryKeys, getCatalogConfig } from '../../services/catalogService';
import { lookupTrackOrder, trackerQueryKeys } from '../../services/trackerService';
import { extractApiError } from '../../utils/apiError';
import { formatLocalizedWibDateTime } from '../../utils/localizedLabels';
import {
  buildRecentTrackSummary,
  clearRecentTracks,
  getRecentTracks,
  removeRecentTrack,
  saveRecentTrack,
  type RecentTrackEntry,
} from '../../utils/recentTracks';
import { buildWaLink } from '../../utils/whatsapp';

const ORDER_CODE_INPUT_REGEX = /^(YNG-)?[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/i;

export default function TrackLookup() {
  const { locale, t, pick } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [code, setCode] = useState('');
  const [whatsappLast4, setWhatsappLast4] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [recentTracks, setRecentTracks] = useState<RecentTrackEntry[]>(() => getRecentTracks());

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.config,
    queryFn: getCatalogConfig,
  });

  const lookupMutation = useMutation({
    mutationFn: lookupTrackOrder,
    onSuccess: (order) => {
      const last4 = whatsappLast4.trim();
      const nextRecent = saveRecentTrack({
        orderCode: order.orderCode,
        phoneLast4: last4,
        summary: buildRecentTrackSummary(order),
      });
      setRecentTracks(nextRecent);

      queryClient.setQueryData(trackerQueryKeys.detail(order.transactionUuid), order);
      queryClient.setQueryData(trackerQueryKeys.detail(order.orderCode), order);
      navigate(`/track/${order.transactionUuid}`, {
        state: {
          lookupCredentials: {
            code: order.orderCode,
            whatsappLast4: last4,
          },
        },
      });
    },
    onError: (err) => {
      const rateLimited = err instanceof ApiClientError && err.status === 429;
      setIsRateLimited(rateLimited);
      const parsed = extractApiError(
        err,
        pick(
          'Pesanan tidak ditemukan. Periksa kembali kode pesanan dan 4 digit terakhir WhatsApp.',
          'Order not found. Please check your order code and the last 4 digits of WhatsApp.'
        )
      );
      setFormError(parsed.message);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setIsRateLimited(false);

    const trimmedCode = code.trim().toUpperCase();
    const trimmedWa = whatsappLast4.trim();

    if (!ORDER_CODE_INPUT_REGEX.test(trimmedCode)) {
      setFormError(
        pick(
          'Masukkan kode pesanan 6 karakter atau format YNG-XXXXXX (tanpa karakter O/0, I/1/L).',
          'Enter a 6-character order code or YNG-XXXXXX format (without O/0, I/1/L).'
        )
      );
      return;
    }

    if (!/^[0-9]{4}$/.test(trimmedWa)) {
      setFormError(
        pick(
          'Masukkan tepat 4 digit terakhir nomor WhatsApp pemesan.',
          'Enter the exact last 4 digits of the customer WhatsApp number.'
        )
      );
      return;
    }

    lookupMutation.mutate({
      code: trimmedCode,
      whatsappLast4: trimmedWa,
    });
  }

  function handleQuickOpenTrack(entry: RecentTrackEntry) {
    navigate(`/track/${encodeURIComponent(entry.orderCode)}`, {
      state: {
        lookupCredentials: {
          code: entry.orderCode,
          whatsappLast4: entry.phoneLast4,
        },
      },
    });
  }

  const adminWhatsapp = configQuery.data?.adminWhatsapp ?? '';
  const waHelpHref = adminWhatsapp
    ? buildWaLink(
        adminWhatsapp,
        pick(
          'Halo YNG Apparel, saya membutuhkan bantuan untuk melacak kode pesanan saya.',
          'Hello YNG Apparel, I need help tracking my order code.'
        )
      )
    : null;

  const roadmapStages = [
    { number: '01', label: t('track.stage1'), icon: ClipboardCheck },
    { number: '02', label: t('track.stage2'), icon: CreditCard },
    { number: '03', label: t('track.stage3'), icon: Layers },
    { number: '04', label: t('track.stage4'), icon: Camera },
    { number: '05', label: t('track.stage5'), icon: Truck },
  ];

  return (
    <div className="w-full space-y-8 pt-6 pb-12 lg:pt-8">
      <EditorialBackBar
        fallbackTo="/"
        breadcrumbs={[{ label: t('breadcrumb.home'), to: '/' }, { label: t('breadcrumb.track') }]}
      />

      <header className="space-y-2 border-b border-line pb-5">
        <p className="eyebrow">YNG Studio · Live Tracker</p>
        <h1 className="font-display text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl">
          {pick('Lacak Progres Produksi & Pengiriman', 'Track Production & Shipping Progress')}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
          {pick(
            'Pantau proses produksi, foto QC, hingga resi pengiriman tanpa perlu masuk akun.',
            'Track production progress, QC photos, and courier delivery without signing in.'
          )}
        </p>
      </header>

      {/* Zona Atas: 2 Kolom Sama Tinggi */}
      <div className="grid w-full grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Kolom Kiri (7 col): Kartu Form Lookup Putih Elevated */}
        <section className="flex h-full w-full min-w-0 flex-col justify-between rounded-sm border border-line bg-surface p-6 lg:col-span-7 lg:p-8">
          <div>
            <div className="border-b border-line pb-4">
              <p className="eyebrow">{pick('Cari Pesanan Anda', 'Find Your Order')}</p>
              <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                {pick(
                  'Kode Order & 4 Digit Terakhir WhatsApp',
                  'Order Code & Last 4 WhatsApp Digits'
                )}
              </h2>
            </div>

            {formError ? (
              <div
                role="alert"
                className={`mt-4 rounded-sm border px-4 py-3 text-xs leading-relaxed sm:text-sm ${
                  isRateLimited
                    ? 'border-amber-200 bg-amber-50 text-status-warn'
                    : 'border-crimson/30 bg-crimson-soft text-crimson'
                }`}
              >
                {formError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="track-order-code" className="block text-xs font-semibold text-ink">
                  {pick('Kode Pesanan', 'Order Code')}
                </label>
                <input
                  id="track-order-code"
                  type="text"
                  required
                  autoCapitalize="characters"
                  autoComplete="off"
                  maxLength={10}
                  value={code}
                  onChange={(event) => {
                    const cleaned = event.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9-]/g, '')
                      .slice(0, 10);
                    setCode(cleaned);
                  }}
                  placeholder={pick('YNG-K7M2QX atau K7M2QX', 'YNG-K7M2QX or K7M2QX')}
                  className="input-sharp mt-1.5 font-mono uppercase tracking-wider"
                />
              </div>

              <div>
                <label htmlFor="track-wa-last4" className="block text-xs font-semibold text-ink">
                  {pick('4 Digit Terakhir Nomor WhatsApp', 'Last 4 Digits of WhatsApp Number')}
                </label>
                <input
                  id="track-wa-last4"
                  type="text"
                  inputMode="numeric"
                  required
                  autoComplete="off"
                  maxLength={4}
                  value={whatsappLast4}
                  onChange={(event) => {
                    const digits = event.target.value.replace(/\D/g, '').slice(0, 4);
                    setWhatsappLast4(digits);
                  }}
                  placeholder="7890"
                  className="input-sharp tabular-price mt-1.5 font-mono tracking-[0.25em]"
                />
              </div>

              <div className="pt-2">
                <EditorialButton
                  type="submit"
                  variant="crimson"
                  fullWidth
                  loading={lookupMutation.isPending}
                >
                  {lookupMutation.isPending
                    ? pick('Mencari Pesanan...', 'Searching Order...')
                    : pick('Lacak Pesanan Sekarang', 'Track Order Now')}
                </EditorialButton>
              </div>
            </form>
          </div>
        </section>

        {/* Kolom Kanan (5 col): Kartu Deep Obsidian 5-Stage Roadmap */}
        <aside className="flex h-full w-full min-w-0 flex-col justify-between gap-6 rounded-sm border border-white/10 bg-ink p-6 text-white lg:col-span-5 lg:p-8">
          <div className="space-y-5">
            <div className="border-b border-white/15 pb-4">
              <div className="mb-2 h-[2px] w-7 bg-crimson" aria-hidden="true" />
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
                {t('track.roadmapEyebrow')}
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-[#F5F3EF]">
                {t('track.roadmapTitle')}
              </h2>
            </div>

            <ol className="relative space-y-4">
              <span
                aria-hidden="true"
                className="absolute bottom-3 left-[11px] top-3 w-px bg-white/15"
              />
              {roadmapStages.map((stage) => {
                const Icon = stage.icon;
                return (
                  <li
                    key={stage.number}
                    className="relative flex items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-white/15 bg-obsidian-elevated font-mono text-[10px] font-semibold text-crimson tabular-nums">
                        {stage.number}
                      </span>
                      <span className="truncate font-sans text-sm font-medium text-[#F5F3EF]">
                        {stage.label}
                      </span>
                    </div>
                    <Icon
                      size={16}
                      strokeWidth={1.5}
                      aria-hidden="true"
                      className="shrink-0 text-white/75"
                    />
                  </li>
                );
              })}
            </ol>
          </div>

          <div
            className={`grid gap-2.5 border-t border-white/15 pt-5 ${
              waHelpHref ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {waHelpHref ? (
              <a
                href={waHelpHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-touch items-center justify-center rounded-sm border border-white/20 px-3.5 py-2 text-center font-sans text-xs font-semibold text-white transition-colors duration-[180ms] hover:bg-white/10"
              >
                {t('track.askAdminWa')}
              </a>
            ) : null}
            <Link
              to="/pesanan"
              className="inline-flex min-h-touch items-center justify-center rounded-sm border border-white/20 px-3.5 py-2 text-center font-sans text-xs font-semibold text-white transition-colors duration-[180ms] hover:bg-white/10"
            >
              {t('track.openMyOrders')}
            </Link>
          </div>
        </aside>
      </div>

      {/* Zona Bawah (100% Full Width): Recently Tracked on This Device */}
      {recentTracks.length > 0 ? (
        <section
          aria-labelledby="recent-tracks-heading"
          className="w-full space-y-4 rounded-sm border border-line bg-surface p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5">
            <div className="min-w-0">
              <h2
                id="recent-tracks-heading"
                className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-[0.08em] text-ink"
              >
                <Clock size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>{t('track.recentTitle')}</span>
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">{t('track.recentSubtitle')}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                clearRecentTracks();
                setRecentTracks([]);
              }}
              className="inline-flex min-h-[36px] items-center rounded-sm px-2 text-xs font-semibold text-ink-muted underline-offset-4 transition-colors hover:text-crimson hover:underline"
            >
              {t('track.clearAll')}
            </button>
          </div>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recentTracks.map((entry) => (
              <li
                key={entry.orderCode}
                className="group flex items-stretch justify-between gap-1 rounded-sm border border-line bg-surface transition-colors duration-[180ms] hover:border-ink"
              >
                <button
                  type="button"
                  onClick={() => handleQuickOpenTrack(entry)}
                  aria-label={t('track.openOrderAria', { code: entry.orderCode })}
                  className="flex min-h-touch min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3.5 text-left focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold tracking-wider text-ink tabular-nums">
                        {entry.orderCode}
                      </span>
                      <span className="font-mono text-xs text-ink-muted tabular-nums">
                        {t('track.maskedPhone', { last4: entry.phoneLast4 })}
                      </span>
                    </div>
                    <p className="truncate text-xs text-ink-muted tabular-nums">
                      {entry.summary ? `${entry.summary} · ` : ''}
                      {t('track.checkedAt', {
                        time: formatLocalizedWibDateTime(entry.updatedAt, locale),
                      })}
                    </p>
                  </div>

                  <ArrowRight
                    size={15}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="shrink-0 text-ink-muted transition-transform duration-[180ms] group-hover:translate-x-[3px] group-hover:text-ink"
                  />
                </button>

                <IconTooltip
                  label={t('track.removeItem')}
                  tooltipPosition="left"
                  onClick={() => setRecentTracks(removeRecentTrack(entry.orderCode))}
                  className="mr-1.5 mt-1.5 h-9 w-9 min-h-[36px] min-w-[36px] shrink-0 text-ink-muted hover:text-crimson"
                >
                  <X size={15} strokeWidth={1.5} aria-hidden="true" />
                </IconTooltip>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
