import { useQuery } from '@tanstack/react-query';
import { LayoutGroup, motion } from 'framer-motion';
import { Heart, PackageSearch, Search, ShoppingBag } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWishlist } from '../../context/WishlistContext';
import { cartQueryKeys, getCartItems } from '../../services/cartService';
import { TAB_SPRING } from '../../utils/motion';
import { IconTooltip } from '../ui/IconTooltip';
import { NotificationBell } from '../ui/NotificationBell';
import { AccountMenu } from './AccountMenu';
import { BrandEssentialLogo } from './BrandEssentialLogo';
import { CartDrawer } from './CartDrawer';
import { CategoryMenu } from './CategoryMenu';
import { LanguageSwitcher } from './LanguageSwitcher';
import { SearchOverlay } from './SearchOverlay';

function DesktopNavLink({ to, label, isActive }: { to: string; label: string; isActive: boolean }) {
  return (
    <Link
      to={to}
      onMouseUp={(event) => event.currentTarget.blur()}
      aria-current={isActive ? 'page' : undefined}
      className={`relative inline-flex h-16 items-center font-display text-[12px] font-medium uppercase tracking-[0.08em] outline-none transition-colors duration-[180ms] focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
        isActive ? 'text-white' : 'text-neutral-300 hover:text-white'
      }`}
    >
      <span>{label}</span>
      {isActive ? (
        <motion.span
          layoutId="public-nav-active-bar"
          transition={TAB_SPRING}
          className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] bg-crimson"
        />
      ) : null}
    </Link>
  );
}

/**
 * Header publik Deep Obsidian:
 * - Desktop (`>= lg`): 1 baris 64px dengan sliding active indicator `layoutId="public-nav-active-bar"`,
 *   shortcut Ctrl+K / ⌘K, wishlist, notifikasi, keranjang, dan menu akun.
 * - Mobile (`< lg`, Hybrid A+B): Top bar 56px (`h-14`) #111111 flush-left Logo YNG & flush-right 3 ikon
 *   (Search, Notifikasi / Lacak Pesanan untuk Guest, dan Tas Belanja) — tanpa tombol hamburger.
 */
export function SiteHeader() {
  const { isGuest, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const { count: wishlistCount } = useWishlist();
  const location = useLocation();

  const [searchOpen, setSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const searchReturnRef = useRef<HTMLElement | null>(null);
  const cartReturnRef = useRef<HTMLElement | null>(null);

  const cartQuery = useQuery({
    queryKey: cartQueryKeys.items,
    queryFn: getCartItems,
    enabled: !isGuest && !authLoading,
  });

  useEffect(() => {
    setSearchOpen(false);
    setCartOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCartOpen(false);
        setSearchOpen((prev) => {
          if (!prev && document.activeElement instanceof HTMLElement) {
            searchReturnRef.current = document.activeElement;
          }
          return !prev;
        });
      }
    };

    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const cartBadgeCount = !isGuest ? (cartQuery.data?.summary.totalItems ?? 0) : 0;
  const isOnCartPage = location.pathname === '/keranjang' || location.pathname === '/cart';
  const isHomeActive = location.pathname === '/';
  const isCustomLabActive = location.pathname.startsWith('/custom-lab');
  const isTrackActive =
    location.pathname.startsWith('/track') || location.pathname.startsWith('/lacak');

  function openSearch() {
    searchReturnRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setCartOpen(false);
    setSearchOpen(true);
  }

  function openCart() {
    if (isOnCartPage) {
      setSearchOpen(false);
      setCartOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    cartReturnRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSearchOpen(false);
    setCartOpen(true);
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#111111]/95 text-white backdrop-blur-md">
        {/* Mobile Top Bar (< lg): 56px, Flush-Left Logo YNG, Flush-Right tepat 3 ikon */}
        <div className="flex h-14 items-center justify-between px-4 lg:hidden">
          <Link
            to="/"
            onMouseUp={(event) => event.currentTarget.blur()}
            className="inline-flex min-h-touch items-center rounded-sm outline-none focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
          >
            <BrandEssentialLogo tone="dark" />
          </Link>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={openSearch}
              aria-label={t('tooltip.search')}
              className="inline-flex h-11 w-11 min-h-touch min-w-touch items-center justify-center rounded-[2px] text-neutral-200 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
            >
              <Search size={20} strokeWidth={1.6} aria-hidden="true" />
            </button>

            {!isGuest && !authLoading ? (
              <NotificationBell tone="dark" variant="public" />
            ) : (
              <Link
                to="/lacak"
                aria-label={t('nav.track')}
                className={`inline-flex h-11 w-11 min-h-touch min-w-touch items-center justify-center rounded-[2px] transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white ${
                  isTrackActive ? 'bg-white/10 text-white' : 'text-neutral-200'
                }`}
              >
                <PackageSearch size={20} strokeWidth={1.6} aria-hidden="true" />
              </Link>
            )}

            <button
              type="button"
              onClick={openCart}
              aria-label={
                cartBadgeCount > 0 ? `${t('tooltip.cart')} (${cartBadgeCount})` : t('tooltip.cart')
              }
              className={`relative inline-flex h-11 w-11 min-h-touch min-w-touch items-center justify-center rounded-[2px] transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white ${
                isOnCartPage ? 'bg-white/10 text-white' : 'text-neutral-200'
              }`}
            >
              <ShoppingBag size={20} strokeWidth={1.6} aria-hidden="true" />
              {cartBadgeCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute right-0.5 top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-[2px] bg-crimson px-1 font-sans text-[10px] font-semibold leading-none text-white tabular-nums ring-2 ring-[#111111]"
                >
                  {cartBadgeCount > 99 ? '99+' : cartBadgeCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        {/* Desktop Header (>= lg): 1 baris 64px */}
        <div className="mx-auto hidden h-16 max-w-[1400px] grid-cols-[1fr_auto_1fr] items-center px-4 sm:px-6 lg:grid lg:px-8 xl:px-12">
          <div className="flex items-center justify-start">
            <Link
              to="/"
              onMouseUp={(event) => event.currentTarget.blur()}
              className="inline-flex min-h-touch items-center rounded-sm outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
            >
              <BrandEssentialLogo tone="dark" />
            </Link>
          </div>

          <LayoutGroup id="public-desktop-nav">
            <nav aria-label={t('nav.primaryAria')} className="flex items-center gap-8">
              <DesktopNavLink to="/" label={t('nav.home')} isActive={isHomeActive} />
              <CategoryMenu />
              <DesktopNavLink
                to="/custom-lab"
                label={t('nav.customLab')}
                isActive={isCustomLabActive}
              />
            </nav>
          </LayoutGroup>

          <div className="flex items-center justify-end gap-1">
            <LanguageSwitcher variant="compact" tone="dark" />
            <IconTooltip label={t('tooltip.search')} tone="headerDark" onClick={openSearch}>
              <Search size={20} strokeWidth={1.5} aria-hidden="true" />
            </IconTooltip>
            <IconTooltip
              label={t('tooltip.wishlist')}
              tone="headerDark"
              to="/wishlist"
              badge={wishlistCount}
            >
              <Heart size={20} strokeWidth={1.5} aria-hidden="true" />
            </IconTooltip>
            {!isGuest && !authLoading ? <NotificationBell tone="dark" variant="public" /> : null}
            <IconTooltip
              label={t('tooltip.cart')}
              tone="headerDark"
              badge={cartBadgeCount}
              badgeVariant="crimson"
              onClick={openCart}
              className={
                isOnCartPage
                  ? 'h-11 w-11 bg-white/10 text-white after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-crimson'
                  : undefined
              }
            >
              <ShoppingBag size={20} strokeWidth={1.5} aria-hidden="true" />
            </IconTooltip>
            <AccountMenu tone="dark" />
          </div>
        </div>
      </header>

      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        returnFocusRef={searchReturnRef}
      />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        returnFocusRef={cartReturnRef}
      />
    </>
  );
}
