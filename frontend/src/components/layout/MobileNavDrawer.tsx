import { useQuery } from '@tanstack/react-query';
import { COLLECTION_STATUS, isStaffRole, isSuperadminRole } from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Heart,
  Lock,
  LogOut,
  Package,
  PackageSearch,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWishlist } from '../../context/WishlistContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import {
  catalogQueryKeys,
  getCatalogCategories,
  getCatalogCollections,
} from '../../services/catalogService';
import { DRAWER_TRANSITION, PANEL_TRANSITION } from '../../utils/motion';
import { BrandEssentialLogo } from './BrandEssentialLogo';
import { IconTooltip } from '../ui/IconTooltip';
import { LanguageSwitcher } from './LanguageSwitcher';

export interface MobileNavDrawerProps {
  open: boolean;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Drawer navigasi mobile Deep Obsidian (`360px` friendly) dengan kategori dinamis, koleksi, bahasa, dan akun.
 */
export function MobileNavDrawer({ open, onClose, returnFocusRef }: MobileNavDrawerProps) {
  const { user, isGuest, logout } = useAuth();
  const { t } = useLanguage();
  const { count: wishlistCount } = useWishlist();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  useBodyScrollLock(open);
  useEscapeKey(open, onClose);

  const categoriesQuery = useQuery({
    queryKey: catalogQueryKeys.categories,
    queryFn: getCatalogCategories,
    enabled: open,
  });

  const collectionsQuery = useQuery({
    queryKey: catalogQueryKeys.collections,
    queryFn: getCatalogCollections,
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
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
  }, [open, returnFocusRef]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      onClose();
      navigate('/');
    } finally {
      setLoggingOut(false);
    }
  }

  const firstName = user?.fullName?.trim().split(/\s+/)[0] || '';
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const collections = useMemo(() => collectionsQuery.data ?? [], [collectionsQuery.data]);

  const drawerContent = (
    <AnimatePresence>
      {open ? (
        <div data-lenis-prevent className="fixed inset-0 z-[990] lg:hidden">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PANEL_TRANSITION}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.nav
            role="dialog"
            aria-modal="true"
            aria-label={t('nav.mobileAria')}
            data-lenis-prevent
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={DRAWER_TRANSITION}
            className="fixed inset-y-0 left-0 z-10 flex w-[88vw] max-w-[360px] flex-col overflow-y-auto border-r border-white/10 bg-obsidian text-white"
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
              <Link
                to="/"
                onClick={onClose}
                className="inline-flex min-h-touch items-center focus-visible:ring-1 focus-visible:ring-white"
              >
                <BrandEssentialLogo tone="dark" />
              </Link>

              <IconTooltip
                label={t('nav.closeMenu')}
                tone="headerDark"
                buttonRef={closeButtonRef}
                tooltipAlign="right"
                onClick={onClose}
              >
                <X size={20} strokeWidth={1.5} aria-hidden="true" />
              </IconTooltip>
            </div>

            <div className="flex flex-1 flex-col divide-y divide-white/10 px-4 py-4">
              <div className="space-y-1 pb-4">
                <NavLink
                  to="/"
                  end
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex min-h-touch items-center py-2 font-display text-sm font-semibold uppercase tracking-[0.14em] transition-colors duration-[180ms] ${
                      isActive
                        ? 'border-l-2 border-crimson pl-3 text-white'
                        : 'text-neutral-300 hover:text-white'
                    }`
                  }
                >
                  {t('nav.home')}
                </NavLink>
                <NavLink
                  to="/katalog"
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex min-h-touch items-center py-2 font-display text-sm font-semibold uppercase tracking-[0.14em] transition-colors duration-[180ms] ${
                      isActive
                        ? 'border-l-2 border-crimson pl-3 text-white'
                        : 'text-neutral-300 hover:text-white'
                    }`
                  }
                >
                  {t('nav.categories')}
                </NavLink>
                <NavLink
                  to="/custom-lab"
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex min-h-touch items-center py-2 font-display text-sm font-semibold uppercase tracking-[0.14em] transition-colors duration-[180ms] ${
                      isActive
                        ? 'border-l-2 border-crimson pl-3 text-white'
                        : 'text-neutral-300 hover:text-white'
                    }`
                  }
                >
                  {t('nav.customLab')}
                </NavLink>
              </div>

              <div className="space-y-4 py-4">
                <div>
                  <p className="mb-2 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
                    {t('nav.categoriesHeading')}
                  </p>
                  <ul className="space-y-0.5">
                    {categories.map((category) => (
                      <li key={category.id}>
                        <Link
                          to={`/katalog?kategori=${encodeURIComponent(category.slug)}`}
                          onClick={onClose}
                          className="flex min-h-touch items-center justify-between gap-3 py-1.5 text-sm text-neutral-200 transition-colors duration-[180ms] hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
                        >
                          <span className="truncate font-medium">{category.name}</span>
                          <span className="font-sans text-[11px] text-neutral-400 tabular-nums">
                            {category.activeModelCount}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                {collections.length > 0 ? (
                  <div>
                    <p className="mb-2 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
                      {t('nav.collectionsHeading')}
                    </p>
                    <ul className="space-y-0.5">
                      {collections.map((collection) => {
                        const isSoldOut = collection.status === COLLECTION_STATUS.SOLD_OUT;
                        return (
                          <li key={collection.id}>
                            <Link
                              to={`/katalog?koleksi=${encodeURIComponent(collection.slug)}`}
                              onClick={onClose}
                              className="flex min-h-touch items-center justify-between gap-3 py-1.5 text-sm text-neutral-200 transition-colors duration-[180ms] hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
                            >
                              <span
                                className={`truncate font-medium ${
                                  isSoldOut ? 'text-neutral-500' : 'text-neutral-200'
                                }`}
                              >
                                {collection.name}
                              </span>
                              <span className="flex shrink-0 items-center gap-2">
                                {isSoldOut ? (
                                  <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-neutral-500">
                                    {t('nav.soldOut')}
                                  </span>
                                ) : null}
                                <span className="font-sans text-[11px] text-neutral-400 tabular-nums">
                                  {collection.activeModelCount}
                                </span>
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}

                <Link
                  to="/katalog"
                  onClick={onClose}
                  className="group flex min-h-touch items-center justify-between border-t border-white/10 pt-2 font-display text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors duration-[180ms] hover:text-neutral-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
                >
                  <span>{t('nav.allCollections')}</span>
                  <ArrowRight
                    size={14}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="transition-transform duration-[180ms] group-hover:translate-x-1"
                  />
                </Link>
              </div>

              <div className="space-y-3 py-4">
                <Link
                  to="/wishlist"
                  onClick={onClose}
                  className="flex min-h-touch items-center justify-between gap-2.5 text-sm font-medium text-neutral-200 transition-colors duration-[180ms] hover:text-white focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Heart size={18} strokeWidth={1.5} aria-hidden="true" />
                    <span>{t('tooltip.wishlist')}</span>
                  </span>
                  {wishlistCount > 0 ? (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-[2px] bg-crimson px-1.5 font-sans text-[10px] font-semibold text-white tabular-nums">
                      {wishlistCount}
                    </span>
                  ) : null}
                </Link>
                <LanguageSwitcher variant="row" tone="dark" />
              </div>

              <div className="pt-4">
                {isGuest ? (
                  <div className="flex flex-col gap-2">
                    <Link
                      to="/login"
                      onClick={onClose}
                      className="inline-flex min-h-touch items-center justify-center rounded-sm border border-crimson bg-crimson px-4 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors duration-[180ms] hover:bg-crimson-hover"
                    >
                      {t('account.login')}
                    </Link>
                    <Link
                      to="/register"
                      onClick={onClose}
                      className="inline-flex min-h-touch items-center justify-center rounded-sm border border-white/25 bg-transparent px-4 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors duration-[180ms] hover:bg-white/10"
                    >
                      {t('account.register')}
                    </Link>
                    <div className="mt-1 border-t border-white/10 pt-2">
                      <Link
                        to="/lacak"
                        onClick={onClose}
                        className="flex min-h-touch items-center gap-2.5 text-xs font-medium text-neutral-300 transition-colors hover:text-white"
                      >
                        <PackageSearch
                          size={15}
                          strokeWidth={1.5}
                          aria-hidden="true"
                          className="shrink-0"
                        />
                        <span>{t('nav.trackInvoice')}</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="pb-1 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-neutral-400">
                      {t('account.hello', { name: firstName })}
                    </p>
                    <Link
                      to="/akun"
                      onClick={onClose}
                      className="flex min-h-touch items-center gap-2.5 text-sm text-neutral-200 transition-colors hover:text-white"
                    >
                      <User size={16} strokeWidth={1.5} aria-hidden="true" />
                      <span>{t('account.tabProfileAddress')}</span>
                    </Link>
                    <Link
                      to="/akun?tab=orders"
                      onClick={onClose}
                      className="flex min-h-touch items-center gap-2.5 text-sm text-neutral-200 transition-colors hover:text-white"
                    >
                      <Package size={16} strokeWidth={1.5} aria-hidden="true" />
                      <span>{t('account.myOrders')}</span>
                    </Link>
                    <Link
                      to="/akun?tab=security"
                      onClick={onClose}
                      className="flex min-h-touch items-center gap-2.5 text-sm text-neutral-200 transition-colors hover:text-white"
                    >
                      <Lock size={16} strokeWidth={1.5} aria-hidden="true" />
                      <span>{t('account.tabSecurity')}</span>
                    </Link>
                    {isSuperadminRole(user?.role) ? (
                      <Link
                        to="/akun?tab=team"
                        onClick={onClose}
                        className="flex min-h-touch items-center justify-between gap-2.5 text-sm text-neutral-200 transition-colors hover:text-white"
                      >
                        <span className="flex items-center gap-2.5">
                          <Users size={16} strokeWidth={1.5} aria-hidden="true" />
                          <span>{t('account.tabTeam')}</span>
                        </span>
                        <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.06em] text-crimson">
                          {t('account.teamRoleBadge')}
                        </span>
                      </Link>
                    ) : null}
                    {isStaffRole(user?.role) ? (
                      <Link
                        to="/admin/dashboard"
                        onClick={onClose}
                        className="flex min-h-touch items-center gap-2.5 text-sm text-neutral-200 transition-colors hover:text-white"
                      >
                        <Shield size={16} strokeWidth={1.5} aria-hidden="true" />
                        <span>{t('account.adminStudio')}</span>
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      disabled={loggingOut}
                      onClick={() => void handleLogout()}
                      className="flex min-h-touch w-full items-center gap-2.5 text-left text-sm text-neutral-200 transition-colors hover:text-white disabled:opacity-40"
                    >
                      <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
                      <span>{loggingOut ? t('account.loggingOut') : t('account.logout')}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.nav>
        </div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(drawerContent, document.body);
}
