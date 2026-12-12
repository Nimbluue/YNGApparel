import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  BarChart3,
  History,
  Landmark,
  Layers,
  LogOut,
  PlusCircle,
  Settings,
  Star,
  Store,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { Link, NavLink } from 'react-router-dom';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { DRAWER_TRANSITION, PANEL_TRANSITION } from '../../utils/motion';

export interface MobileAdminMenuSheetProps {
  open: boolean;
  onClose: () => void;
  fullName: string;
  email: string;
  initials: string;
  isSuperadmin: boolean;
  onLogout: () => Promise<void> | void;
}

interface AdminMenuShortcut {
  to: string;
  label: string;
  sublabel: string;
  icon: LucideIcon;
  superadminOnly?: boolean;
}

const MENU_SHORTCUTS: ReadonlyArray<AdminMenuShortcut> = [
  {
    to: '/admin/master',
    label: 'Master Data',
    sublabel: 'Model, bahan, harga',
    icon: Layers,
  },
  {
    to: '/admin/reviews',
    label: 'Ulasan',
    sublabel: 'Moderasi rating',
    icon: Star,
  },
  {
    to: '/admin/orders/new',
    label: 'Order Manual',
    sublabel: 'Input WA / IG',
    icon: PlusCircle,
  },
  {
    to: '/admin/payment-accounts',
    label: 'Rekening',
    sublabel: 'Bank & QRIS',
    icon: Landmark,
    superadminOnly: true,
  },
  {
    to: '/admin/settings',
    label: 'Pengaturan',
    sublabel: 'Beranda & ongkir',
    icon: Settings,
    superadminOnly: true,
  },
  {
    to: '/admin/reports',
    label: 'Laporan Keuangan',
    sublabel: 'Omzet & ekspor CSV',
    icon: BarChart3,
    superadminOnly: true,
  },
  {
    to: '/admin/audit',
    label: 'Audit Log',
    sublabel: 'Aktivitas sistem',
    icon: History,
    superadminOnly: true,
  },
  {
    to: '/admin/tim',
    label: 'Manajemen Tim',
    sublabel: 'Staf & akses',
    icon: Users,
    superadminOnly: true,
  },
];

/**
 * Bottom Sheet Menu Admin Studio (`createPortal(..., document.body)`, `z-[999]`, `max-h-[88dvh]`)
 * dengan kartu identitas admin, grid shortcut operasional 2 kolom, serta link Toko Publik & Keluar.
 */
export function MobileAdminMenuSheet({
  open,
  onClose,
  fullName,
  email,
  initials,
  isSuperadmin,
  onLogout,
}: MobileAdminMenuSheetProps) {
  useBodyScrollLock(open);
  useEscapeKey(open, onClose);

  if (typeof document === 'undefined') {
    return null;
  }

  const visibleShortcuts = MENU_SHORTCUTS.filter((item) => !item.superadminOnly || isSuperadmin);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div data-lenis-prevent className="fixed inset-0 z-[999] lg:hidden">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PANEL_TRANSITION}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />

          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Menu Operasional Admin Studio"
            data-lenis-prevent
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={DRAWER_TRANSITION}
            className="fixed inset-x-0 bottom-0 z-10 flex max-h-[88dvh] flex-col overflow-hidden rounded-t-2xl border-t border-black/10 bg-[#FAF9F6] text-ink shadow-2xl"
          >
            {/* Grab Handle & Header */}
            <div className="shrink-0 border-b border-black/10 px-4 pb-3 pt-2.5">
              <div
                aria-hidden="true"
                className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-black/20"
              />
              <div className="flex items-center justify-between gap-3">
                <p className="font-display text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
                  Menu Admin Studio
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup menu admin"
                  className="inline-flex h-10 w-10 min-h-0 items-center justify-center rounded-full border border-black/10 bg-white text-ink active:bg-parchment"
                >
                  <X size={18} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
              {/* Atas: Kartu Identitas Admin */}
              <Link
                to="/admin/profil"
                onClick={onClose}
                className="flex items-center justify-between gap-3 rounded-xl border border-black/10 bg-white p-3.5 transition-colors active:bg-parchment/70"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#111111] font-display text-xs font-semibold tracking-wider text-bone"
                  >
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-display text-sm font-semibold text-ink">
                        {fullName}
                      </p>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] ${
                          isSuperadmin
                            ? 'border-[#991B1B]/25 bg-[#FDF2F2] text-[#991B1B]'
                            : 'border-black/10 bg-parchment text-ink-muted'
                        }`}
                      >
                        {isSuperadmin ? 'SUPERADMIN' : 'ADMIN'}
                      </span>
                    </div>
                    <p className="truncate text-xs text-ink-muted">{email}</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#991B1B]">
                      Profil &amp; Keamanan →
                    </p>
                  </div>
                </div>
              </Link>

              {/* Tengah: Grid 2 Kolom Shortcut Operasional */}
              <div className="grid grid-cols-2 gap-2.5">
                {visibleShortcuts.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex min-h-[72px] flex-col justify-between rounded-xl border p-3.5 transition-colors active:bg-parchment/70 ${
                          isActive
                            ? 'border-[#991B1B]/40 bg-[#FDF2F2]/60 text-ink'
                            : 'border-black/10 bg-white text-ink'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                              isActive ? 'bg-[#991B1B] text-white' : 'bg-parchment text-ink'
                            }`}
                          >
                            <Icon size={17} strokeWidth={1.6} aria-hidden="true" />
                          </span>
                          <div className="mt-2.5 min-w-0">
                            <p className="truncate font-display text-xs font-semibold text-ink">
                              {item.label}
                            </p>
                            <p className="truncate text-[11px] text-ink-muted">{item.sublabel}</p>
                          </div>
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>

              {/* Bawah: Baris Aksi Toko Publik & Keluar */}
              <div className="divide-y divide-black/10 overflow-hidden rounded-xl border border-black/10 bg-white">
                <Link
                  to="/"
                  onClick={onClose}
                  className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-ink active:bg-parchment/60"
                >
                  <span className="flex items-center gap-3">
                    <Store
                      size={18}
                      strokeWidth={1.6}
                      className="text-ink-muted"
                      aria-hidden="true"
                    />
                    <span>Buka Toko Publik ↗</span>
                  </span>
                  <ArrowUpRight size={16} className="text-ink-muted" aria-hidden="true" />
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void onLogout();
                  }}
                  className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-[#991B1B] active:bg-[#FDF2F2]"
                >
                  <LogOut size={18} strokeWidth={1.6} aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          </motion.section>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
