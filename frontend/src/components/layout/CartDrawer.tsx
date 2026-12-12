import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicGarmentModelDto } from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Maximize2, ShoppingBag, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useCartStore } from '../../lib/store';
import { cartQueryKeys, deleteCartItem, getCartItems } from '../../services/cartService';
import {
  catalogQueryKeys,
  getCatalogConfig,
  getCatalogModels,
} from '../../services/catalogService';
import { extractApiError } from '../../utils/apiError';
import { formatRupiah } from '../../utils/formatRupiah';
import { resolveModelColorImageUrl } from '../../utils/modelColors';
import { DRAWER_TRANSITION, PANEL_TRANSITION, STUDIO_EASE } from '../../utils/motion';
import { EditorialButton } from '../ui/EditorialButton';
import { IconTooltip } from '../ui/IconTooltip';
import { useToast } from '../ui/toastContext';

export interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Floating "Keranjang" drawer dengan checkbox checkout, DP Gatekeeper Progress Bar,
 * metadata spec-sheet per item tersinkron dengan `useCartStore`, dan tombol buka halaman penuh.
 */
export function CartDrawer({ open, onClose, returnFocusRef }: CartDrawerProps) {
  const { isGuest, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const isOnCartPage = location.pathname === '/keranjang' || location.pathname === '/cart';

  const checkedItems = useCartStore((s) => s.checkedItems);
  const toggleItem = useCartStore((s) => s.toggleItem);
  const setCheckedItems = useCartStore((s) => s.setCheckedItems);
  const checkAll = useCartStore((s) => s.checkAll);
  const uncheckAll = useCartStore((s) => s.uncheckAll);

  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const initializedRef = useRef(false);

  useBodyScrollLock(open);
  useEscapeKey(open, onClose);

  const cartEnabled = !isGuest && !authLoading;

  const cartQuery = useQuery({
    queryKey: cartQueryKeys.items,
    queryFn: getCartItems,
    enabled: cartEnabled,
  });

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.config,
    queryFn: getCatalogConfig,
    enabled: open,
  });

  const modelsQuery = useQuery({
    queryKey: catalogQueryKeys.models,
    queryFn: getCatalogModels,
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      if (cartEnabled) {
        void cartQuery.refetch();
      }
      const timer = window.setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(timer);
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef?.current?.focus();
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hanya refetch ketika state open atau kesiapan auth berubah
  }, [open, cartEnabled]);

  const deleteMutation = useMutation({
    mutationFn: (cartItemUuid: string) => deleteCartItem(cartItemUuid),
    onSuccess: async (_data, deletedUuid) => {
      const currentChecked = Array.from(useCartStore.getState().checkedItems).filter(
        (uuid) => uuid !== deletedUuid
      );
      setCheckedItems(currentChecked);
      await queryClient.invalidateQueries({ queryKey: cartQueryKeys.items });
      toast(t('cart.removed'), 'ok');
    },
    onError: (err) => {
      toast(extractApiError(err, t('cart.loadError')).message, 'err');
    },
  });

  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);
  const modelById = useMemo(() => {
    const map = new Map<number, PublicGarmentModelDto>();
    for (const model of models) {
      map.set(model.id, model);
    }
    return map;
  }, [models]);

  const recommendedModels = useMemo(() => models.slice(0, 4), [models]);

  const items = useMemo(() => cartQuery.data?.items ?? [], [cartQuery.data?.items]);
  const summary = cartQuery.data?.summary;

  const availableUuids = useMemo(
    () => items.filter((item) => item.isAvailable).map((item) => item.cartItemUuid),
    [items]
  );

  // Sinkronkan default pilihan saat keranjang pertama kali dimuat dan bersihkan UUID yang sudah tidak tersedia
  useEffect(() => {
    if (!cartQuery.data) return;

    const validSet = new Set(availableUuids);
    const pruned = Array.from(checkedItems).filter((uuid) => validSet.has(uuid));

    if (!initializedRef.current) {
      initializedRef.current = true;
      if (pruned.length === 0 && availableUuids.length > 0) {
        setCheckedItems(availableUuids);
      } else if (pruned.length !== checkedItems.size) {
        setCheckedItems(pruned);
      }
      return;
    }

    if (pruned.length !== checkedItems.size) {
      setCheckedItems(pruned);
    }
  }, [availableUuids, cartQuery.data, checkedItems, setCheckedItems]);

  const selectedItems = useMemo(
    () => items.filter((item) => item.isAvailable && checkedItems.has(item.cartItemUuid)),
    [checkedItems, items]
  );

  const selectedUuids = useMemo(
    () => selectedItems.map((item) => item.cartItemUuid),
    [selectedItems]
  );

  const selectedQty = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.itemQty, 0),
    [selectedItems]
  );

  const selectedSubtotal = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.lineSubtotal, 0),
    [selectedItems]
  );

  const allAvailableChecked =
    availableUuids.length > 0 && selectedUuids.length === availableUuids.length;

  const dpMinQty = summary?.dpMinQty ?? configQuery.data?.dpMinQty ?? 12;
  const dpPercent = summary?.dpPercent ?? configQuery.data?.dpPercent ?? 70;
  const missingForDp = Math.max(0, dpMinQty - selectedQty);
  const dpProgressPct = Math.min(100, Math.round((selectedQty / Math.max(1, dpMinQty)) * 100));

  function handleToggleAll() {
    if (allAvailableChecked) {
      uncheckAll();
    } else {
      checkAll(availableUuids);
    }
  }

  function handleCheckout() {
    if (selectedUuids.length === 0) return;
    setCheckedItems(selectedUuids);
    onClose();
    navigate('/checkout');
  }

  const drawerContent = (
    <AnimatePresence>
      {open ? (
        <div data-lenis-prevent className="fixed inset-0 z-[999]">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PANEL_TRANSITION}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={t('cart.title')}
            data-lenis-prevent
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={DRAWER_TRANSITION}
            className="fixed inset-y-0 right-0 z-10 flex h-[100dvh] w-full max-w-[420px] flex-col border-l border-line bg-surface md:inset-y-3 md:right-3 md:h-[calc(100dvh-1.5rem)] md:rounded-sm md:border md:border-line md:shadow-2xl"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.1em] text-ink">
                  {t('cart.title')}
                </h2>
                <span className="rounded-sm border border-line bg-parchment px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] text-ink tabular-nums">
                  {t('cart.pcsUpper', { count: selectedQty })}
                </span>
                {!isGuest && summary ? (
                  <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                    {t('cart.capacity', { count: summary.totalItems, max: summary.maxItems })}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1">
                {!isOnCartPage ? (
                  <IconTooltip
                    label={t('cart.openFullPage')}
                    tooltipPosition="bottom"
                    onClick={() => {
                      onClose();
                      navigate('/keranjang');
                    }}
                    className="h-11 w-11 text-ink hover:bg-parchment"
                  >
                    <Maximize2 size={18} strokeWidth={1.5} aria-hidden="true" />
                  </IconTooltip>
                ) : null}

                <IconTooltip
                  label={t('cart.close')}
                  buttonRef={closeButtonRef}
                  tooltipAlign="right"
                  onClick={onClose}
                  className="h-11 w-11 text-ink hover:bg-parchment"
                >
                  <X size={20} strokeWidth={1.5} aria-hidden="true" />
                </IconTooltip>
              </div>
            </div>

            {!isGuest && items.length > 0 ? (
              <div className="flex shrink-0 items-center justify-between border-b border-line bg-surface px-5 py-2.5 text-xs">
                <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-2.5 font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={allAvailableChecked}
                    disabled={availableUuids.length === 0}
                    onChange={handleToggleAll}
                    className="h-4 w-4 shrink-0 cursor-pointer accent-crimson disabled:cursor-not-allowed disabled:opacity-40"
                  />
                  <span>{t('cart.selectAll')}</span>
                </label>
                <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                  {t('cart.selectedCount', {
                    selected: selectedUuids.length,
                    total: availableUuids.length,
                  })}
                </span>
              </div>
            ) : null}

            {!isGuest ? (
              <div className="shrink-0 border-b border-line bg-parchment px-5 py-3">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-ink">
                    {missingForDp > 0
                      ? t('cart.dpMissing', { missing: missingForDp, percent: dpPercent })
                      : t('cart.dpUnlocked', { percent: dpPercent })}
                  </span>
                  <span className="shrink-0 font-sans font-semibold text-ink tabular-nums">
                    {selectedQty}/{dpMinQty}
                  </span>
                </div>
                <div
                  className="mt-2 h-1 w-full overflow-hidden bg-stone"
                  role="progressbar"
                  aria-label={t('cart.dpTargetLabel', { percent: dpPercent })}
                  aria-valuenow={Math.min(selectedQty, dpMinQty)}
                  aria-valuemin={0}
                  aria-valuemax={dpMinQty}
                >
                  <motion.div
                    className={`h-full ${missingForDp === 0 ? 'bg-status-ok' : 'bg-crimson'}`}
                    initial={false}
                    animate={{ width: `${dpProgressPct}%` }}
                    transition={{ duration: 0.3, ease: STUDIO_EASE }}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex-1 overflow-y-auto px-5 py-5">
              {!isGuest && cartQuery.isLoading ? (
                <div className="space-y-4" aria-busy="true">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="flex gap-3 border-b border-line pb-4">
                      <div className="aspect-[3/4] w-20 shrink-0 animate-pulse bg-stone" />
                      <div className="flex-1 space-y-2 py-1">
                        <div className="h-4 w-3/4 animate-pulse rounded-sm bg-stone" />
                        <div className="h-3 w-1/2 animate-pulse rounded-sm bg-stone" />
                        <div className="h-4 w-1/3 animate-pulse rounded-sm bg-stone" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : !isGuest && cartQuery.isError ? (
                <div className="space-y-4 py-8 text-center">
                  <p className="text-sm text-status-err">
                    {extractApiError(cartQuery.error, t('cart.loadError')).message}
                  </p>
                  <EditorialButton
                    variant="secondary"
                    size="sm"
                    onClick={() => void cartQuery.refetch()}
                  >
                    {t('cart.retry')}
                  </EditorialButton>
                </div>
              ) : isGuest || items.length === 0 ? (
                <div className="space-y-8">
                  <div className="border-b border-line pb-6 pt-2 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-sm border border-line bg-parchment">
                      <ShoppingBag
                        size={20}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        className="text-ink"
                      />
                    </div>
                    <h3 className="font-display text-base font-semibold text-ink">
                      {t('cart.emptyTitle')}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                      {isGuest ? t('cart.guestBody') : t('cart.emptyBody')}
                    </p>
                    <div className="mt-5 flex flex-col gap-2.5">
                      <EditorialButton
                        to="/custom-lab"
                        variant="crimson"
                        fullWidth
                        onClick={onClose}
                      >
                        {t('cart.startCustomLab')}
                      </EditorialButton>
                      {isGuest ? (
                        <EditorialButton
                          to="/login"
                          state={{ from: { pathname: '/keranjang' } }}
                          variant="secondary"
                          fullWidth
                          onClick={onClose}
                        >
                          {t('cart.login')}
                        </EditorialButton>
                      ) : null}
                    </div>
                  </div>

                  {recommendedModels.length > 0 ? (
                    <div>
                      <p className="mb-3 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                        {t('cart.recommendations')}
                      </p>
                      <div className="grid grid-cols-2 gap-4">
                        {recommendedModels.map((model) => (
                          <Link
                            key={model.id}
                            to={`/custom-lab?model=${encodeURIComponent(model.slug)}`}
                            onClick={onClose}
                            className="group block"
                          >
                            <div className="aspect-[3/4] w-full overflow-hidden rounded-sm border border-line bg-stone">
                              {model.imageUrl ? (
                                <img
                                  src={model.imageUrl}
                                  alt={model.name}
                                  className="h-full w-full object-cover transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center font-display text-xl font-bold uppercase tracking-[0.14em] text-ink-muted">
                                  {model.name.slice(0, 2)}
                                </div>
                              )}
                            </div>
                            <p className="mt-2 truncate text-xs font-medium text-ink transition-colors duration-[180ms] group-hover:text-crimson">
                              {model.name}
                            </p>
                            <p className="mt-0.5 font-sans text-[11px] text-ink-muted tabular-nums">
                              {t('search.startingFrom', { price: formatRupiah(model.basePrice) })}
                            </p>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  {items.map((item) => {
                    const catalogModel = modelById.get(item.modelId);
                    const modelName =
                      item.pricing?.modelName ?? catalogModel?.name ?? `Model #${item.modelId}`;
                    const fabricName = item.pricing?.fabricName ?? '';
                    const colorName = item.pricing?.colorName ?? item.config.colorName ?? '';
                    const colorHex = item.pricing?.colorHex ?? item.config.colorHex ?? '#d4d4d4';
                    const thumbnailUrl = resolveModelColorImageUrl(catalogModel, colorName);
                    const spotsCount = item.config.prints.length;
                    const isDeleting =
                      deleteMutation.isPending && deleteMutation.variables === item.cartItemUuid;
                    const isChecked = item.isAvailable && checkedItems.has(item.cartItemUuid);

                    return (
                      <li
                        key={item.cartItemUuid}
                        className="flex items-start gap-3 py-4 first:pt-0"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={!item.isAvailable}
                          onChange={() => toggleItem(item.cartItemUuid)}
                          aria-label={t('cart.selectItemAria', { name: modelName })}
                          className="mt-1.5 h-4 w-4 shrink-0 cursor-pointer accent-crimson disabled:cursor-not-allowed disabled:opacity-40"
                        />

                        <Link
                          to={`/custom-lab?edit=${encodeURIComponent(item.cartItemUuid)}`}
                          onClick={onClose}
                          className="aspect-[3/4] w-[72px] shrink-0 overflow-hidden rounded-sm border border-line bg-stone"
                        >
                          {thumbnailUrl ? (
                            <img
                              src={thumbnailUrl}
                              alt={modelName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center font-display text-sm font-bold uppercase tracking-[0.12em] text-ink-muted">
                              {modelName.slice(0, 2)}
                            </div>
                          )}
                        </Link>

                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                to={`/custom-lab?edit=${encodeURIComponent(item.cartItemUuid)}`}
                                onClick={onClose}
                                className="block truncate font-display text-sm font-semibold text-ink hover:text-crimson"
                              >
                                {modelName}
                              </Link>

                              {/* Spec-sheet metadata ala studio */}
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-[11px] text-ink-muted">
                                {colorName ? (
                                  <span className="inline-flex items-center gap-1.5 text-ink">
                                    <span
                                      aria-hidden="true"
                                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                                      style={{ backgroundColor: colorHex }}
                                    />
                                    <span className="truncate">{colorName}</span>
                                  </span>
                                ) : null}
                                {fabricName ? <span>· {fabricName}</span> : null}
                              </div>

                              <div className="mt-1 flex flex-wrap items-center gap-2 font-sans text-[11px] text-ink-muted tabular-nums">
                                <span className="rounded-sm border border-line bg-parchment px-1.5 py-0.5 text-ink">
                                  {t('cart.pcsUpper', { count: item.itemQty })}
                                </span>
                                <span>
                                  {spotsCount > 0
                                    ? t('cart.spotsCount', { count: spotsCount })
                                    : t('cart.plain')}
                                </span>
                              </div>

                              {!item.isAvailable ? (
                                <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.08em] text-crimson">
                                  {t('cart.unavailable')}
                                </p>
                              ) : null}
                            </div>

                            <IconTooltip
                              label={t('cart.deletePermanentTooltip')}
                              tooltipPosition="left"
                              onClick={() => {
                                if (!isDeleting) {
                                  deleteMutation.mutate(item.cartItemUuid);
                                }
                              }}
                              className="h-9 w-9 min-h-[36px] min-w-[36px] shrink-0 text-ink-muted hover:text-crimson"
                            >
                              {isDeleting ? (
                                <Loader2
                                  size={16}
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                  className="animate-spin"
                                />
                              ) : (
                                <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                              )}
                            </IconTooltip>
                          </div>

                          <p className="mt-2 font-sans text-sm font-semibold text-ink tabular-nums">
                            {formatRupiah(item.lineSubtotal)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {!isGuest && items.length > 0 && summary ? (
              <div className="shrink-0 border-t border-white/10 bg-ink px-5 py-4 text-white">
                <div className="mb-1 flex items-center justify-between text-xs text-neutral-400">
                  <span>{t('cart.totalQty')}</span>
                  <span className="font-sans tabular-nums text-neutral-200">
                    {t('cart.pcs', { count: selectedQty })}
                  </span>
                </div>
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="font-display text-sm font-medium text-[#F5F3EF]">
                    {t('cart.subtotal')}
                  </span>
                  <span className="font-sans text-lg font-bold text-white tabular-nums">
                    {formatRupiah(selectedSubtotal)}
                  </span>
                </div>
                <p className="mb-4 text-[11px] text-neutral-400">
                  {availableUuids.length === 0
                    ? t('cart.noAvailable')
                    : selectedUuids.length === 0
                      ? t('cart.noneSelected')
                      : t('cart.shippingNote')}
                </p>

                <EditorialButton
                  variant="crimson"
                  fullWidth
                  disabled={selectedUuids.length === 0}
                  onClick={handleCheckout}
                >
                  {t('cart.checkout')}
                </EditorialButton>

                {!isOnCartPage ? (
                  <Link
                    to="/keranjang"
                    onClick={onClose}
                    className="mt-2.5 inline-flex min-h-touch w-full items-center justify-center rounded-sm border border-white/25 bg-transparent px-4 font-display text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors duration-[180ms] hover:border-white/50 hover:bg-white/10"
                  >
                    {t('cart.viewFull')}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(drawerContent, document.body);
}
