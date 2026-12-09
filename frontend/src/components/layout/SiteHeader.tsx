import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Heart, Menu, Search, ShoppingBag } from 'lucide-react';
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
import { MobileNavDrawer } from './MobileNavDrawer';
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
          layoutId="public-nav-indicator"
          transition={TAB_SPRING}
          className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] bg-crimson"
        />
      ) : null}
    </Link>
  );
}

/**
 * Header publik Deep Obsidian 1 baris (64px), indikator aktif Velvet Crimson (`layoutId="public-nav-indicator"`),
 * shortcut Ctrl+K / ⌘K Command Palette, badge Wishlist & Keranjang, serta Mobile Drawer.
 */
export function SiteHeader() {
  const { isGuest, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const { count: wishlistCount } = useWishlist();
  const location = useLocation();

  const [searchOpen, setSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const searchReturnRef = useRef<HTMLElement | null>(null);
  const cartReturnRef = useRef<HTMLElement | null>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement>(null);

  const cartQuery = useQuery({
    queryKey: cartQueryKeys.items,
    queryFn: getCartItems,
    enabled: !isGuest && !authLoading,
  });

  useEffect(() => {
    setSearchOpen(false);
    setCartOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCartOpen(false);
        setMobileOpen(false);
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
    setMobileOpen(false);
    setSearchOpen(true);
  }

  function openCart() {
    if (isOnCartPage) {
      setSearchOpen(false);
      setCartOpen(false);
      setMobileOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    cartReturnRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSearchOpen(false);
    setMobileOpen(false);
    setCartOpen(true);
  }

  function openMobileMenu() {
    setSearchOpen(false);
    setCartOpen(false);
    setMobileOpen(true);
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-obsidian/95 text-white backdrop-blur-md">
        <div className="mx-auto grid h-16 max-w-[1400px] grid-cols-[1fr_auto_1fr] items-center px-4 sm:px-6 lg:px-8 xl:px-12">
          <div className="flex items-center justify-start">
            <Link
              to="/"
              onMouseUp={(event) => event.currentTarget.blur()}
              className="inline-flex min-h-touch items-center rounded-sm outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
            >
              <BrandEssentialLogo tone="dark" />
            </Link>
          </div>

          <nav aria-label={t('nav.primaryAria')} className="hidden items-center gap-8 lg:flex">
            <DesktopNavLink to="/" label={t('nav.home')} isActive={isHomeActive} />
            <DesktopNavLink
              to="/custom-lab"
              label={t('nav.customLab')}
              isActive={isCustomLabActive}
            />
            <CategoryMenu />
            <DesktopNavLink to="/track" label={t('nav.track')} isActive={isTrackActive} />
          </nav>

          <div className="flex items-center justify-end gap-0.5 sm:gap-1">
            <div className="hidden items-center gap-1 lg:flex">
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

            <div className="flex items-center gap-0.5 lg:hidden">
              <IconTooltip label={t('tooltip.search')} tone="headerDark" onClick={openSearch}>
                <Search size={20} strokeWidth={1.5} aria-hidden="true" />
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
              <IconTooltip
                label={t('nav.menu')}
                tone="headerDark"
                buttonRef={mobileMenuBtnRef}
                ariaExpanded={mobileOpen}
                onClick={openMobileMenu}
                hideTooltip
              >
                <Menu size={20} strokeWidth={1.5} aria-hidden="true" />
              </IconTooltip>
            </div>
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
      <MobileNavDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        returnFocusRef={mobileMenuBtnRef}
      />
    </>
  );
}
