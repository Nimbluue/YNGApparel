import type { UserRole } from '@yng/shared';
import { ShieldAlert } from 'lucide-react';
import { useEffect } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
  role?: UserRole;
  allowedRoles?: readonly UserRole[];
  redirectTo?: string;
  forbiddenTitle?: string;
  forbiddenMessage?: string;
  fallbackTo?: string;
  fallbackLabel?: string;
}

export default function ProtectedRoute({
  role,
  allowedRoles,
  redirectTo = '/login',
  forbiddenTitle = 'Akses Terbatas',
  forbiddenMessage = 'Akun Anda tidak memiliki izin untuk membuka halaman ini.',
  fallbackTo = '/',
  fallbackLabel = 'Kembali ke Beranda',
}: ProtectedRouteProps) {
  const { user, isGuest, checked, loading, checkSession } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!checked && !loading) {
      void checkSession();
    }
  }, [checked, loading, checkSession]);

  if (!checked || loading) {
    return (
      <div className="rounded-[2px] border border-line bg-surface p-6 text-center text-sm text-muted">
        Memverifikasi sesi akun...
      </div>
    );
  }

  if (isGuest || !user) {
    return <Navigate to={redirectTo} replace state={{ from: location }} />;
  }

  const permitted =
    allowedRoles && allowedRoles.length > 0
      ? allowedRoles.includes(user.role)
      : role
        ? user.role === role
        : true;

  if (!permitted) {
    return (
      <div className="mx-auto my-8 max-w-xl rounded-[2px] border border-line bg-surface p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[2px] border border-line bg-parchment text-crimson">
          <ShieldAlert size={20} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <p className="mt-4 font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-crimson tabular-nums">
          403 · Akses Khusus
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-ink">{forbiddenTitle}</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">{forbiddenMessage}</p>
        <div className="mt-6 flex justify-center">
          <Link to={fallbackTo}>
            <Button type="button" variant="primary">
              {fallbackLabel}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
