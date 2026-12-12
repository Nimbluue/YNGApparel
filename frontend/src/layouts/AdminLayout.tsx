import { isStaffRole, isSuperadminRole } from '@yng/shared';
import { motion } from 'framer-motion';
import {
  BarChart3,
  ClipboardList,
  Columns3,
  CreditCard,
  History,
  Landmark,
  Layers,
  LogOut,
  Settings,
  Star,
  Store,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { MobileAdminBottomNav } from '../components/admin/MobileAdminBottomNav';
import { MobileAdminMenuSheet } from '../components/admin/MobileAdminMenuSheet';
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
  superadminOnly?: boolean;
}> = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: Columns3 },
  { to: '/admin/orders', label: 'Order', icon: ClipboardList, end: true },
  { to: '/admin/payments', label: 'Pembayaran', icon: CreditCard },
  { to: '/admin/reviews', label: 'Ulasan', icon: Star },
  { to: '/admin/master', label: 'Master Data', icon: Layers },
  { to: '/admin/payment-accounts', label: 'Rekening', icon: Landmark, superadminOnly: true },
  { to: '/admin/settings', label: 'Pengaturan', icon: Settings, superadminOnly: true },
  { to: '/admin/reports', label: 'Laporan Keuangan', icon: BarChart3, superadminOnly: true },
  { to: '/admin/audit', label: 'Audit Log', icon: History, superadminOnly: true },
];

function resolveAdminSectionTitle(pathname: string): string {
  if (pathname.startsWith('/admin/tim')) {
    return 'Manajemen Tim';
  }
  if (pathname.startsWith('/admin/profil')) {
    return 'Profil & Keamanan';
  }
  if (pathname.startsWith('/admin/orders/new') || pathname.startsWith('/admin/orders/manual')) {
    return 'Input Order Manual';
  }
  if (pathname.startsWith('/admin/orders/') && pathname !== '/admin/orders') {
    return 'Detail Pesanan';
  }
  if (pathname.startsWith('/admin/rekening')) {
    return 'Rekening';
  }
  if (pathname.startsWith('/admin/pengaturan')) {
    return 'Pengaturan';
  }
  if (pathname.startsWith('/admin/laporan')) {
    return 'Laporan Keuangan';
  }
  const matched = ADMIN_NAV_ITEMS.find((item) => pathname.startsWith(item.to));
  return matched?.label ?? 'Ruang Produksi';
}

function getAdminInitials(fullName?: string | null, email?: string | null): string {
  const cleaned = (fullName ?? '').trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
    }
    return cleaned.slice(0, 2).toUpperCase();
  }
  const emailPrefix = (email ?? '').split('@')[0]?.trim() ?? '';
  return (emailPrefix.slice(0, 2) || 'AD').toUpperCase();
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isDashboardBoard = location.pathname === '/admin/dashboard';
  const isManualOrder =
    location.pathname.startsWith('/admin/orders/new') ||
    location.pathname.startsWith('/admin/orders/manual');
  const isOrderDetail =
    location.pathname.startsWith('/admin/orders/') &&
    location.pathname !== '/admin/orders' &&
    !isManualOrder;

  const isStaff = isStaffRole(user?.role);
  const isSuperadmin = isSuperadminRole(user?.role);
  const visibleNavItems = ADMIN_NAV_ITEMS.filter((item) => !item.superadminOnly || isSuperadmin);
  const roleLabel = isSuperadmin ? 'Superadmin' : 'Staf Admin';
  const activeSectionTitle = resolveAdminSectionTitle(location.pathname);
  const initials = getAdminInitials(user?.fullName, user?.email);

  const hideMobileBottomNav = !isStaff || isOrderDetail || isManualOrder;

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen bg-parchment text-ink">
      {/* Architectural Flush-Rail Sidebar (Desktop >= lg) */}
      {isStaff ? (
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[248px] lg:shrink-0 lg:flex-col lg:border-r lg:border-line lg:bg-bone">
          <div className="border-b border-line px-5 py-4">
            <Link to="/admin" className="flex items-center gap-2.5 focus-visible:outline-ink">
              <BrandEssentialLogo tone="light" />
              <div className="min-w-0">
                <p className="truncate font-display text-xs font-semibold uppercase tracking-[0.06em] text-ink">
                  Ruang Produksi
                </p>
                <p className="truncate font-sans text-[11px] text-ink-muted">
                  YNG Apparel · {roleLabel}
                </p>
              </div>
            </Link>
          </div>

          <NavLink
            to="/admin/profil"
            onMouseUp={(event) => event.currentTarget.blur()}
            className={({ isActive }) =>
              `relative flex items-center gap-3 border-b border-line px-5 py-3.5 transition-colors hover:bg-parchment/70 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ink ${
                isActive ? 'bg-parchment/60' : ''
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-2 left-0 w-[2.5px] bg-crimson"
                  />
                ) : null}
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink font-display text-[11px] font-semibold tracking-wider text-bone"
                >
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-display text-xs font-semibold text-ink">
                      {user?.fullName || roleLabel}
                    </p>
                    <span
                      className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-sans text-[9px] font-semibold uppercase tracking-[0.06em] ${
                        isSuperadmin
                          ? 'border-ink bg-ink text-bone'
                          : 'border-line bg-parchment text-ink-muted'
                      }`}
                    >
                      {roleLabel}
                    </span>
                  </div>
                  <p className="truncate font-sans text-[11px] text-ink-muted">{user?.email}</p>
                  <p className="mt-0.5 font-sans text-[10px] font-medium text-ink-muted/80">
                    Profil &amp; Keamanan →
                  </p>
                </div>
              </>
            )}
          </NavLink>

          <nav aria-label="Navigasi Admin" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onMouseUp={(event) => event.currentTarget.blur()}
                  className={({ isActive }) =>
                    `relative flex min-h-touch items-center gap-2.5 rounded-[2px] px-3.5 py-2 font-sans text-xs transition-colors duration-[180ms] focus:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
                      isActive
                        ? 'font-semibold text-ink'
                        : 'font-medium text-ink-muted hover:bg-parchment/80 hover:text-ink'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <motion.span
                          layoutId="admin-flush-rail-indicator"
                          transition={TAB_SPRING}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-1.5 left-0 w-[2.5px] bg-crimson"
                        />
                      ) : null}
                      <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="space-y-1 border-t border-line px-3 py-3">
            {isSuperadmin ? (
              <NavLink
                to="/admin/tim"
                onMouseUp={(event) => event.currentTarget.blur()}
                className={({ isActive }) =>
                  `relative flex min-h-touch items-center gap-2.5 rounded-[2px] px-3.5 py-2 font-sans text-xs transition-colors ${
                    isActive
                      ? 'bg-parchment font-semibold text-ink'
                      : 'font-medium text-ink-muted hover:bg-parchment hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-1.5 left-0 w-[2.5px] bg-crimson"
                      />
                    ) : null}
                    <Users size={15} strokeWidth={1.5} aria-hidden="true" />
                    <span>Manajemen Tim</span>
                  </>
                )}
              </NavLink>
            ) : null}
            <Link
              to="/"
              className="flex min-h-touch items-center gap-2.5 rounded-[2px] px-3.5 py-2 font-sans text-xs font-medium text-ink-muted transition-colors hover:bg-parchment hover:text-ink"
            >
              <Store size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>Buka Toko Publik</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex min-h-touch w-full items-center gap-2.5 rounded-[2px] px-3.5 py-2 text-left font-sans text-xs font-medium text-ink-muted transition-colors hover:bg-crimson-soft hover:text-crimson"
            >
              <LogOut size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </aside>
      ) : null}

      {/* Kolom Konten Utama */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Admin Top Bar (< lg): Warm Ivory 56px, Flush-Left Logo YNG, Flush-Right Notifikasi + Avatar */}
        <header className="sticky top-0 z-30 border-b border-black/10 bg-[#FAF9F6]/95 backdrop-blur-md lg:border-line lg:bg-bone/95">
          <div className="flex h-14 items-center justify-between gap-3 px-4 lg:hidden">
            <Link
              to="/admin/dashboard"
              className="inline-flex min-h-touch items-center rounded-sm focus-visible:outline-ink"
            >
              <BrandEssentialLogo tone="light" />
            </Link>

            <div className="flex shrink-0 items-center gap-1.5">
              {isStaff ? (
                <>
                  <NotificationBell tone="light" variant="admin" />
                  <Link
                    to="/admin/profil"
                    aria-label="Profil & Keamanan Admin"
                    className="inline-flex h-11 w-11 min-h-touch min-w-touch items-center justify-center rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-ink"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111111] font-display text-[11px] font-semibold tracking-wider text-bone">
                      {initials}
                    </span>
                  </Link>
                </>
              ) : (
                <Link
                  to="/"
                  aria-label="Ke Situs Publik"
                  className="inline-flex h-11 w-11 min-h-touch min-w-touch items-center justify-center rounded-sm text-ink hover:bg-parchment"
                >
                  <Store size={18} strokeWidth={1.5} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>

          {/* Desktop Admin Top Bar (>= lg) */}
          <div className="hidden h-14 items-center justify-between gap-3 px-8 lg:flex">
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold uppercase tracking-[0.08em] text-ink">
                {activeSectionTitle}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isStaff ? (
                <>
                  <NotificationBell tone="light" variant="admin" />
                  <IconTooltip
                    to="/"
                    label="Buka Toko Publik"
                    tone="light"
                    tooltipPosition="bottom"
                  >
                    <Store size={18} strokeWidth={1.5} aria-hidden="true" />
                  </IconTooltip>
                  <IconTooltip
                    label="Keluar dari Admin"
                    tone="light"
                    tooltipPosition="bottom"
                    tooltipAlign="right"
                    onClick={() => void handleLogout()}
                  >
                    <LogOut size={18} strokeWidth={1.5} aria-hidden="true" />
                  </IconTooltip>
                </>
              ) : (
                <IconTooltip
                  to="/"
                  label="Ke Situs Publik"
                  tone="light"
                  tooltipPosition="bottom"
                  tooltipAlign="right"
                >
                  <Store size={18} strokeWidth={1.5} aria-hidden="true" />
                </IconTooltip>
              )}
            </div>
          </div>
        </header>

        <main
          className={
            isDashboardBoard
              ? `w-full flex-1 px-4 pt-4 sm:px-6 lg:px-8 lg:py-8 ${
                  hideMobileBottomNav
                    ? 'pb-[calc(92px+env(safe-area-inset-bottom))] lg:pb-8'
                    : 'pb-[calc(80px+env(safe-area-inset-bottom))] lg:pb-8'
                }`
              : `mx-auto w-full max-w-[1320px] flex-1 px-4 pt-5 sm:px-6 lg:px-8 lg:py-8 xl:px-10 ${
                  hideMobileBottomNav
                    ? 'pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-12'
                    : 'pb-[calc(80px+env(safe-area-inset-bottom))] lg:pb-12'
                }`
          }
        >
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.15 }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      {isStaff ? (
        <>
          <MobileAdminBottomNav
            hidden={hideMobileBottomNav}
            menuOpen={mobileMenuOpen}
            onOpenMenu={() => setMobileMenuOpen(true)}
          />
          <MobileAdminMenuSheet
            open={mobileMenuOpen}
            onClose={() => setMobileMenuOpen(false)}
            fullName={user?.fullName || roleLabel}
            email={user?.email ?? ''}
            initials={initials}
            isSuperadmin={isSuperadmin}
            onLogout={handleLogout}
          />
        </>
      ) : null}
    </div>
  );
}
