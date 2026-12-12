import { isStaffRole, isSuperadminRole } from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, LogOut, Package, PackageSearch, Shield, User, Users } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { PANEL_TRANSITION } from '../../utils/motion';
import { IconTooltip } from '../ui/IconTooltip';

export interface AccountMenuProps {
  tone?: 'light' | 'dark';
}

/**
 * Menu dropdown akun pengguna pada sisi kanan navbar desktop.
 */
export function AccountMenu({ tone = 'dark' }: AccountMenuProps) {
  const { user, isGuest, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEscapeKey(open, () => setOpen(false));

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      setOpen(false);
      navigate('/');
    } finally {
      setLoggingOut(false);
    }
  }

  const firstName = user?.fullName?.trim().split(/\s+/)[0] || '';

  return (
    <div ref={containerRef} className="relative">
      <IconTooltip
        label={t('tooltip.account')}
        tone={tone === 'dark' ? 'headerDark' : 'light'}
        ariaExpanded={open}
        ariaControls={panelId}
        ariaHaspopup="menu"
        hideTooltip={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <User size={20} strokeWidth={1.5} aria-hidden="true" />
      </IconTooltip>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={panelId}
            role="menu"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={PANEL_TRANSITION}
            className="absolute right-0 top-full z-40 mt-2 w-60 rounded-[2px] border border-line bg-surface py-2 text-ink shadow-[0_20px_48px_-12px_rgba(17,17,16,0.24)]"
          >
            {isGuest ? (
              <div className="flex flex-col">
                <Link
                  to="/login"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex min-h-touch items-center px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-[180ms] hover:bg-parchment"
                >
                  {t('account.login')}
                </Link>
                <Link
                  to="/register"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex min-h-touch items-center px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-[180ms] hover:bg-parchment"
                >
                  {t('account.register')}
                </Link>
                <div className="my-1 border-t border-line" />
                <Link
                  to="/lacak"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex min-h-touch items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-ink-muted transition-colors duration-[180ms] hover:bg-parchment hover:text-ink"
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
            ) : (
              <div className="flex flex-col">
                <div className="border-b border-line px-4 py-2.5">
                  <p className="truncate font-sans text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    {t('account.hello', { name: firstName })}
                  </p>
                </div>
                <Link
                  to="/akun"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex min-h-touch items-center gap-2.5 px-4 py-2.5 text-sm text-ink transition-colors duration-[180ms] hover:bg-parchment"
                >
                  <User size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t('account.tabProfileAddress')}</span>
                </Link>
                <Link
                  to="/akun?tab=orders"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex min-h-touch items-center gap-2.5 px-4 py-2.5 text-sm text-ink transition-colors duration-[180ms] hover:bg-parchment"
                >
                  <Package size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t('account.myOrders')}</span>
                </Link>
                <Link
                  to="/akun?tab=wishlist"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex min-h-touch items-center gap-2.5 px-4 py-2.5 text-sm text-ink transition-colors duration-[180ms] hover:bg-parchment"
                >
                  <Heart size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t('tooltip.wishlist')}</span>
                </Link>
                <Link
                  to="/akun?tab=security"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex min-h-touch items-center gap-2.5 px-4 py-2.5 text-sm text-ink transition-colors duration-[180ms] hover:bg-parchment"
                >
                  <Shield size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t('account.tabSecurity')}</span>
                </Link>
                {isSuperadminRole(user?.role) ? (
                  <Link
                    to="/akun?tab=team"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex min-h-touch items-center justify-between gap-2.5 px-4 py-2.5 text-sm text-ink transition-colors duration-[180ms] hover:bg-parchment"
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
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex min-h-touch items-center gap-2.5 px-4 py-2.5 text-sm text-ink transition-colors duration-[180ms] hover:bg-parchment"
                  >
                    <Shield size={16} strokeWidth={1.5} aria-hidden="true" />
                    <span>{t('account.adminStudio')}</span>
                  </Link>
                ) : null}
                <div className="my-1 border-t border-line" />
                <button
                  type="button"
                  role="menuitem"
                  disabled={loggingOut}
                  onClick={() => void handleLogout()}
                  className="flex min-h-touch w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-ink transition-colors duration-[180ms] hover:bg-crimson-soft hover:text-crimson disabled:opacity-40"
                >
                  <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>{loggingOut ? t('account.loggingOut') : t('account.logout')}</span>
                </button>
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
