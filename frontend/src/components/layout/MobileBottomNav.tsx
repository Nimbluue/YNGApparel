import { LayoutGroup, motion } from 'framer-motion';
import { Heart, Home, Layers, LayoutGrid, User } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWishlist } from '../../context/WishlistContext';
import { TAB_SPRING } from '../../utils/motion';

export interface MobileBottomNavProps {
  hidden?: boolean;
}

/**
 * Navigasi Bottom Tab Bar fixed khusus viewport mobile (`< lg`), 5 tab presisi:
 * Home, Katalog, Custom Lab, Wishlist, Akun — dengan indikator aktif merah YNG di tepi atas tab.
 */
export function MobileBottomNav({ hidden = false }: MobileBottomNavProps) {
  const { isGuest } = useAuth();
  const { pick } = useLanguage();
  const { count: wishlistCount } = useWishlist();
  const location = useLocation();

  if (hidden) {
    return null;
  }

  const pathname = location.pathname;
  const searchParams = new URLSearchParams(location.search);
  const accountTabParam = searchParams.get('tab');

  const isHomeActive = pathname === '/';
  const isCatalogActive = pathname === '/katalog' || pathname === '/catalog';
  const isCustomLabActive = pathname.startsWith('/custom-lab');
  const isWishlistActive =
    pathname === '/wishlist' || (pathname === '/akun' && accountTabParam === 'wishlist');
  const isAccountActive =
    (pathname === '/akun' && accountTabParam !== 'wishlist') ||
    pathname === '/account' ||
    pathname.startsWith('/pesanan') ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/lupa-sandi' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/atur-ulang-sandi';

  const items = [
    {
      key: 'home',
      to: '/',
      label: 'Home',
      icon: Home,
      active: isHomeActive,
      badge: 0,
    },
    {
      key: 'catalog',
      to: '/katalog',
      label: pick('Katalog', 'Catalog'),
      icon: LayoutGrid,
      active: isCatalogActive,
      badge: 0,
    },
    {
      key: 'custom-lab',
      to: '/custom-lab',
      label: 'Custom Lab',
      icon: Layers,
      active: isCustomLabActive,
      badge: 0,
    },
    {
      key: 'wishlist',
      to: '/wishlist',
      label: 'Wishlist',
      icon: Heart,
      active: isWishlistActive,
      badge: wishlistCount,
    },
    {
      key: 'account',
      to: isGuest ? '/login' : '/akun',
      label: pick('Akun', 'Account'),
      icon: User,
      active: isAccountActive,
      badge: 0,
    },
  ] as const;

  return (
    <LayoutGroup id="mobile-bottom-nav">
      <nav
        aria-label={pick('Navigasi bawah seluler', 'Mobile bottom navigation')}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-[#FAF9F6]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid h-[60px] grid-cols-5 items-stretch">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={item.active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
                  item.active ? 'text-[#991B1B]' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {item.active ? (
                  <motion.span
                    layoutId="mobile-bottom-nav-indicator"
                    transition={TAB_SPRING}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 top-0 h-[2px] bg-[#991B1B]"
                  />
                ) : null}

                <span className="relative inline-flex items-center justify-center">
                  <Icon size={20} strokeWidth={item.active ? 2 : 1.6} aria-hidden="true" />
                  {item.badge > 0 ? (
                    <span
                      aria-hidden="true"
                      className="absolute -right-2 -top-1 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#991B1B] px-1 font-sans text-[9px] font-semibold leading-none text-white tabular-nums ring-1 ring-[#FAF9F6]"
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </span>

                <span className="max-w-full truncate font-sans text-[10px] font-medium leading-tight tracking-[0.01em] sm:text-[11px]">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </LayoutGroup>
  );
}
