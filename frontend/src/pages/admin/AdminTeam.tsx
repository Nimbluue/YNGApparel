import { History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TeamManagementPanel } from '../../components/account/AccountTeamTab';
import { Button } from '../../components/ui/Button';

/**
 * Halaman Manajemen Tim native di dalam ruang kerja Admin (`/admin/tim`, khusus Superadmin).
 */
export default function AdminTeam() {
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
            Superadmin · Kontrol Akses Studio
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink sm:text-3xl">
            Manajemen Tim
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-muted sm:text-sm">
            Undang staf produksi baru, kirim ulang tautan aktivasi, serta kelola status akses tim
            secara langsung dari ruang kerja Admin.
          </p>
        </div>

        <Link to="/admin/audit">
          <Button type="button" variant="secondary" size="sm">
            <History size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>Buka Audit Log</span>
          </Button>
        </Link>
      </header>

      <TeamManagementPanel forceIndonesian />
    </div>
  );
}
