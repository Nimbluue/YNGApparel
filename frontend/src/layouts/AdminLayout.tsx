import { USER_ROLE } from '@yng/shared';
import { motion } from 'framer-motion';
import {
  BarChart3,
  ClipboardList,
  Columns3,
  CreditCard,
  Landmark,
  Layers,
  LogOut,
  Settings,
  Star,
  Store,
  type LucideIcon,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandEssentialLogo } from '../components/layout/BrandEssentialLogo';
import { IconTooltip } from '../components/ui/IconTooltip';
import { NotificationBell } from '../components/ui/NotificationBell';
import { useAuth } from '../context/AuthContext';
import { TAB_SPRING } from '../utils/motion';

const ADMIN_NAV_ITEMS: ReadonlyArray<{
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}> = [
  { to: '/admin/kanban', label: 'Dashboard', icon: Columns3 },
  { to: '/admin/orders', label: 'Order', icon: ClipboardList, end: true },
  { to: '/admin/payments', label: 'Pembayaran', icon: CreditCard },
  { to: '/admin/reviews', label: 'Ulasan', icon: Star },
  { to: '/admin/master', label: 'Master Data', icon: Layers },
  { to: '/admin/payment-accounts', label: 'Rekening', icon: Landmark },
  { to: '/admin/settings', label: 'Pengaturan', icon: Settings },
  { to: '/admin/reports', label: 'Laporan Keuangan', icon: BarChart3 },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isKanban = location.pathname === '/admin/kanban';

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen flex-col bg-parchment text-ink">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-obsidian text-white">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-2 px-4 py-2 sm:gap-3 sm:px-6 lg:px-8 xl:px-12">
          <Link to="/admin" className="flex min-h-[40px] min-w-0 items-center gap-2.5 sm:gap-3">
            <BrandEssentialLogo tone="dark" />
            <div className="min-w-0">
              <p className="truncate font-sans text-xs font-semibold tracking-[0.02em] text-white sm:text-sm">
                Ruang Produksi
              </p>
              <p className="hidden truncate font-sans text-[11px] font-medium text-neutral-400 sm:block">
                YNG Apparel · Admin
              </p>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {user?.role === USER_ROLE.ADMIN ? (
              <>
                <span className="mr-1 hidden font-sans text-xs text-neutral-400 md:inline">
                  {user.email}
                </span>
                <NotificationBell tone="dark" variant="admin" />
                <IconTooltip to="/" label="Buka Toko Publik" tone="dark" tooltipPosition="bottom">
                  <Store size={18} strokeWidth={1.5} aria-hidden="true" />
                </IconTooltip>
                <IconTooltip
                  label="Keluar dari Admin"
                  tone="dark"
                  tooltipPosition="bottom"
                  onClick={() => void handleLogout()}
                >
                  <LogOut size={18} strokeWidth={1.5} aria-hidden="true" />
                </IconTooltip>
              </>
            ) : (
              <IconTooltip to="/" label="Ke Situs Publik" tone="dark" tooltipPosition="bottom">
                <Store size={18} strokeWidth={1.5} aria-hidden="true" />
              </IconTooltip>
            )}
          </div>
        </div>

        {user?.role === USER_ROLE.ADMIN ? (
          <nav aria-label="Navigasi Admin" className="border-t border-white/10 bg-obsidian">
            <div className="mx-auto flex max-w-[1400px] flex-nowrap items-center gap-1 overflow-x-auto px-3 [scrollbar-width:none] sm:px-6 lg:px-8 xl:px-12 [&::-webkit-scrollbar]:hidden">
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onMouseUp={(event) => event.currentTarget.blur()}
                    className={({ isActive }) =>
                      `relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap px-3 py-2 font-sans text-xs transition-colors duration-[180ms] focus:outline-none focus-visible:text-white ${
                        isActive
                          ? 'font-medium text-white hover:bg-white/5'
                          : 'font-normal text-neutral-400 hover:bg-white/5 hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon size={15} strokeWidth={1.5} aria-hidden="true" />
                        <span>{item.label}</span>
                        {isActive ? (
                          <motion.span
                            layoutId="admin-nav-indicator"
                            transition={TAB_SPRING}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-crimson"
                          />
                        ) : null}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </nav>
        ) : null}
      </header>

      <main
        className={
          isKanban
            ? 'w-full flex-1 px-4 pb-16 pt-6 sm:px-6 sm:py-8 lg:px-8'
            : 'mx-auto w-full max-w-[1400px] flex-1 px-4 pb-16 pt-6 sm:px-6 sm:py-8 lg:px-8 xl:px-12'
        }
      >
        <Outlet />
      </main>
    </div>
  );
}
