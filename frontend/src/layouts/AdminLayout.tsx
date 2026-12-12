import { isStaffRole, isSuperadminRole } from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  ClipboardList,
  Columns3,
  CreditCard,
  History,
  Landmark,
  Layers,
  LogOut,
  Menu,
  Settings,
  Star,
  Store,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandEssentialLogo } from '../components/layout/BrandEssentialLogo';
import { PageTransition } from '../components/motion/MotionPrimitives';
import { IconTooltip } from '../components/ui/IconTooltip';
import { NotificationBell } from '../components/ui/NotificationBell';
import { useAuth } from '../context/AuthContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { DRAWER_TRANSITION, PANEL_TRANSITION, TAB_SPRING } from '../utils/motion';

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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isDashboardBoard = location.pathname === '/admin/dashboard';
  const isStaff = isStaffRole(user?.role);
  const isSuperadmin = isSuperadminRole(user?.role);
  const visibleNavItems = ADMIN_NAV_ITEMS.filter((item) => !item.superadminOnly || isSuperadmin);
  const roleLabel = isSuperadmin ? 'Superadmin' : 'Staf Admin';
  const activeSectionTitle = resolveAdminSectionTitle(location.pathname);
  const initials = getAdminInitials(user?.fullName, user?.email);

  useBodyScrollLock(mobileNavOpen);
  useEscapeKey(mobileNavOpen, () => setMobileNavOpen(false));

  useEffect(() => {
    setMobileNavOpen(false);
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
        {/* Header Tipis Presisi */}
        <header className="sticky top-0 z-30 border-b border-line bg-bone/95 backdrop-blur-sm">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              {isStaff ? (
                <div className="lg:hidden">
                  <IconTooltip
                    label="Menu Navigasi Admin"
                    tone="light"
                    tooltipAlign="left"
                    ariaExpanded={mobileNavOpen}
                    onClick={() => setMobileNavOpen(true)}
                  >
                    <Menu size={20} strokeWidth={1.5} aria-hidden="true" />
                  </IconTooltip>
                </div>
              ) : null}

              <Link to="/admin" className="flex items-center gap-2 lg:hidden">
                <BrandEssentialLogo tone="light" />
              </Link>

              <span className="hidden h-4 w-px bg-line lg:hidden" aria-hidden="true" />

              <div className="min-w-0">
                <p className="truncate font-display text-xs font-semibold uppercase tracking-[0.08em] text-ink sm:text-sm">
                  {activeSectionTitle}
                </p>
              </div>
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
              ? 'w-full flex-1 px-4 pb-16 pt-6 sm:px-6 sm:py-8 lg:px-8'
              : 'mx-auto w-full max-w-[1320px] flex-1 px-4 pb-16 pt-6 sm:px-6 sm:py-8 lg:px-8 xl:px-10'
          }
        >
          <PageTransition key={location.pathname}>
            <Outlet />
          </PageTransition>
        </main>
      </div>

      {/* Mobile Drawer Navigasi Admin (< lg) */}
      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {isStaff && mobileNavOpen ? (
                <div data-lenis-prevent className="fixed inset-0 z-[990] lg:hidden">
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PANEL_TRANSITION}
                    onClick={() => setMobileNavOpen(false)}
                    className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
                  />

                  <motion.nav
                    role="dialog"
                    aria-modal="true"
                    aria-label="Navigasi Admin Mobile"
                    data-lenis-prevent
                    initial={{ x: '-100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '-100%' }}
                    transition={DRAWER_TRANSITION}
                    className="fixed inset-y-0 left-0 z-10 flex w-[84vw] max-w-[300px] flex-col border-r border-line bg-bone text-ink"
                  >
                    <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
                      <div className="flex items-center gap-2">
                        <BrandEssentialLogo tone="light" />
                        <span className="font-display text-xs font-semibold uppercase tracking-[0.06em] text-ink">
                          Admin
                        </span>
                      </div>
                      <IconTooltip
                        label="Tutup Menu"
                        tone="light"
                        compact
                        tooltipAlign="right"
                        onClick={() => setMobileNavOpen(false)}
                      >
                        <X size={18} strokeWidth={1.5} aria-hidden="true" />
                      </IconTooltip>
                    </div>

                    <Link
                      to="/admin/profil"
                      onClick={() => setMobileNavOpen(false)}
                      className="block border-b border-line px-4 py-3 transition-colors hover:bg-parchment/70"
                    >
                      <div className="flex items-center gap-2">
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
                    </Link>

                    <div className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
                      {visibleNavItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.end}
                            onClick={() => setMobileNavOpen(false)}
                            className={({ isActive }) =>
                              `relative flex min-h-touch items-center gap-2.5 rounded-[2px] px-3.5 py-2 font-sans text-xs transition-colors ${
                                isActive
                                  ? 'border-l-[2.5px] border-crimson bg-parchment font-semibold text-ink'
                                  : 'font-medium text-ink-muted hover:bg-parchment/70 hover:text-ink'
                              }`
                            }
                          >
                            <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                            <span>{item.label}</span>
                          </NavLink>
                        );
                      })}
                    </div>

                    <div className="space-y-1 border-t border-line px-3 py-3">
                      {isSuperadmin ? (
                        <NavLink
                          to="/admin/tim"
                          onClick={() => setMobileNavOpen(false)}
                          className={({ isActive }) =>
                            `flex min-h-touch items-center gap-2.5 rounded-[2px] px-3.5 py-2 text-xs transition-colors ${
                              isActive
                                ? 'border-l-[2.5px] border-crimson bg-parchment font-semibold text-ink'
                                : 'font-medium text-ink-muted hover:bg-parchment hover:text-ink'
                            }`
                          }
                        >
                          <Users size={15} strokeWidth={1.5} aria-hidden="true" />
                          <span>Manajemen Tim</span>
                        </NavLink>
                      ) : null}
                      <Link
                        to="/"
                        onClick={() => setMobileNavOpen(false)}
                        className="flex min-h-touch items-center gap-2.5 rounded-[2px] px-3.5 py-2 text-xs font-medium text-ink-muted hover:bg-parchment hover:text-ink"
                      >
                        <Store size={15} strokeWidth={1.5} aria-hidden="true" />
                        <span>Buka Toko Publik</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="flex min-h-touch w-full items-center gap-2.5 rounded-[2px] px-3.5 py-2 text-left text-xs font-medium text-ink-muted hover:bg-crimson-soft hover:text-crimson"
                      >
                        <LogOut size={15} strokeWidth={1.5} aria-hidden="true" />
                        <span>Keluar</span>
                      </button>
                    </div>
                  </motion.nav>
                </div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
    </div>
  );
}
