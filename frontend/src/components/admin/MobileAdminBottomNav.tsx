import { LayoutGroup, motion } from 'framer-motion';
import { ClipboardList, Columns3, CreditCard, LayoutGrid } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { TAB_SPRING } from '../../utils/motion';

export interface MobileAdminBottomNavProps {
  hidden?: boolean;
  menuOpen: boolean;
  onOpenMenu: () => void;
}

const MENU_ROUTE_PREFIXES = [
  '/admin/master',
  '/admin/payment-accounts',
  '/admin/rekening',
  '/admin/settings',
  '/admin/pengaturan',
  '/admin/reports',
  '/admin/laporan',
  '/admin/audit',
  '/admin/reviews',
  '/admin/tim',
  '/admin/profil',
  '/admin/orders/new',
  '/admin/orders/manual',
] as const;

/**
 * Bottom Tab Bar fixed khusus Admin Studio pada viewport mobile (`< lg`), 4 tab presisi:
 * Dashboard, Order, Bayar, dan Menu (pembuka MobileAdminMenuSheet).
 */
export function MobileAdminBottomNav({
  hidden = false,
  menuOpen,
  onOpenMenu,
}: MobileAdminBottomNavProps) {
  const location = useLocation();

  if (hidden) {
    return null;
  }

  const pathname = location.pathname;
  const isMenuRoute = MENU_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isDashboardActive = !menuOpen && (pathname === '/admin' || pathname === '/admin/dashboard');
  const isOrdersActive =
    !menuOpen &&
    pathname.startsWith('/admin/orders') &&
    !pathname.startsWith('/admin/orders/new') &&
    !pathname.startsWith('/admin/orders/manual');
  const isPaymentsActive = !menuOpen && pathname.startsWith('/admin/payments');
  const isMenuActive = menuOpen || isMenuRoute;

  return (
    <LayoutGroup id="mobile-admin-bottom-nav">
      <nav
        aria-label="Navigasi bawah Admin Studio"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-[#FAF9F6]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid h-[60px] grid-cols-4 items-stretch">
          <Link
            to="/admin/dashboard"
            aria-current={isDashboardActive ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
              isDashboardActive ? 'text-[#991B1B]' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {isDashboardActive ? (
              <motion.span
                layoutId="mobile-admin-nav-indicator"
                transition={TAB_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-[2px] bg-[#991B1B]"
              />
            ) : null}
            <Columns3 size={20} strokeWidth={isDashboardActive ? 2 : 1.6} aria-hidden="true" />
            <span className="max-w-full truncate font-sans text-[10px] font-medium leading-tight sm:text-[11px]">
              Dashboard
            </span>
          </Link>

          <Link
            to="/admin/orders"
            aria-current={isOrdersActive ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
              isOrdersActive ? 'text-[#991B1B]' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {isOrdersActive ? (
              <motion.span
                layoutId="mobile-admin-nav-indicator"
                transition={TAB_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-[2px] bg-[#991B1B]"
              />
            ) : null}
            <ClipboardList size={20} strokeWidth={isOrdersActive ? 2 : 1.6} aria-hidden="true" />
            <span className="max-w-full truncate font-sans text-[10px] font-medium leading-tight sm:text-[11px]">
              Order
            </span>
          </Link>

          <Link
            to="/admin/payments"
            aria-current={isPaymentsActive ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
              isPaymentsActive ? 'text-[#991B1B]' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {isPaymentsActive ? (
              <motion.span
                layoutId="mobile-admin-nav-indicator"
                transition={TAB_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-[2px] bg-[#991B1B]"
              />
            ) : null}
            <CreditCard size={20} strokeWidth={isPaymentsActive ? 2 : 1.6} aria-hidden="true" />
            <span className="max-w-full truncate font-sans text-[10px] font-medium leading-tight sm:text-[11px]">
              Bayar
            </span>
          </Link>

          <button
            type="button"
            onClick={onOpenMenu}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
              isMenuActive ? 'text-[#991B1B]' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {isMenuActive ? (
              <motion.span
                layoutId="mobile-admin-nav-indicator"
                transition={TAB_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-[2px] bg-[#991B1B]"
              />
            ) : null}
            <LayoutGrid size={20} strokeWidth={isMenuActive ? 2 : 1.6} aria-hidden="true" />
            <span className="max-w-full truncate font-sans text-[10px] font-medium leading-tight sm:text-[11px]">
              Menu
            </span>
          </button>
        </div>
      </nav>
    </LayoutGroup>
  );
}
