import { useQuery } from '@tanstack/react-query';
import { ADMIN_AUDIT_ACTION, USER_ROLE } from '@yng/shared';
import { Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminRefreshButton } from '../../components/admin/AdminRefreshButton';
import { ScrollReveal } from '../../components/motion/MotionPrimitives';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Spinner } from '../../components/ui/Spinner';
import { adminTeamQueryKeys, listAdminAuditLogs } from '../../services/adminTeamService';
import { formatWibDateTime } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';

const ACTION_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: 'Semua Aktivitas' },
  { value: ADMIN_AUDIT_ACTION.TEAM_STAFF_INVITED, label: 'Undang Staf Baru' },
  { value: ADMIN_AUDIT_ACTION.TEAM_INVITE_RESENT, label: 'Kirim Ulang Undangan' },
  { value: ADMIN_AUDIT_ACTION.TEAM_STAFF_DEACTIVATED, label: 'Nonaktifkan Staf' },
  { value: ADMIN_AUDIT_ACTION.TEAM_STAFF_REACTIVATED, label: 'Aktifkan Kembali Staf' },
  { value: ADMIN_AUDIT_ACTION.PAYMENT_ACCOUNT_CREATED, label: 'Buat Rekening' },
  { value: ADMIN_AUDIT_ACTION.PAYMENT_ACCOUNT_UPDATED, label: 'Ubah Rekening' },
  { value: ADMIN_AUDIT_ACTION.PAYMENT_ACCOUNT_DEACTIVATED, label: 'Nonaktifkan Rekening' },
  { value: ADMIN_AUDIT_ACTION.SETTINGS_UPDATED, label: 'Ubah Pengaturan Sistem' },
];

const PAGE_LIMIT = 20;

export default function AuditLogs() {
  const [actionFilter, setActionFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryParams = {
    action: actionFilter || undefined,
    search: debouncedSearch || undefined,
    page,
    limit: PAGE_LIMIT,
  };

  const logsQuery = useQuery({
    queryKey: adminTeamQueryKeys.auditLogs(queryParams),
    queryFn: () => listAdminAuditLogs(queryParams),
    refetchOnWindowFocus: true,
  });

  const hasFilter = Boolean(actionFilter || searchInput.trim());
  const items = logsQuery.data?.items ?? [];
  const meta = logsQuery.data?.meta ?? { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 };

  function handleReset() {
    setActionFilter('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
            Superadmin · Kepatuhan & Keamanan
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink">
            Audit Log Aktivitas Tim
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-muted">
            Catatan kronologis setiap undangan staf, perubahan status akses, perubahan rekening
            tujuan transfer, dan perubahan pengaturan studio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/tim">
            <Button type="button" variant="secondary" size="sm">
              <Users size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>Manajemen Tim</span>
            </Button>
          </Link>
          <AdminRefreshButton
            label="Muat ulang audit log"
            isFetching={logsQuery.isFetching}
            onClick={() => void logsQuery.refetch()}
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid gap-3 border-b border-line pb-5 sm:grid-cols-[240px_1fr_auto]">
        <Select
          aria-label="Filter jenis aktivitas"
          value={actionFilter}
          onChange={(event) => {
            setActionFilter(event.target.value);
            setPage(1);
          }}
        >
          {ACTION_OPTIONS.map((opt) => (
            <option key={opt.value || 'all'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>

        <Input
          aria-label="Cari ringkasan atau email aktor"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Cari email aktor, ringkasan aktivitas, atau target ID..."
        />

        {hasFilter ? (
          <Button type="button" variant="secondary" onClick={handleReset}>
            Reset Filter
          </Button>
        ) : null}
      </div>

      <ScrollReveal>
        {logsQuery.isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : logsQuery.isError ? (
          <ErrorState
            message={extractApiError(logsQuery.error, 'Gagal memuat audit log.').message}
            retry={() => void logsQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            eyebrow="Audit Log"
            title="Belum ada catatan audit"
            description={
              hasFilter
                ? 'Tidak ada aktivitas yang cocok dengan filter saat ini.'
                : 'Aktivitas manajemen tim, rekening, dan pengaturan kritis akan tampil di sini.'
            }
          />
        ) : (
          <div className="space-y-4">
            {/* Mobile Card List (< lg) */}
            <div className="grid grid-cols-1 gap-3 lg:hidden">
              {items.map((log) => (
                <article
                  key={log.uuid}
                  className="space-y-2.5 rounded-lg border border-black/10 bg-white p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-block rounded-[2px] border border-line bg-parchment px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.04em] text-ink">
                      {log.action}
                    </span>
                    <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                      {formatWibDateTime(log.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm font-medium leading-snug text-ink">{log.summary}</p>

                  <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
                    <span className="font-semibold text-ink">
                      {log.actorName || log.actorEmail}
                    </span>
                    <span
                      className={`rounded-[2px] border px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.05em] ${
                        log.actorRole === USER_ROLE.SUPERADMIN
                          ? 'border-ink bg-ink text-bone'
                          : 'border-line bg-parchment text-ink-muted'
                      }`}
                    >
                      {log.actorRole}
                    </span>
                    <span className="text-ink-muted">· {log.targetType}</span>
                  </div>

                  {Object.keys(log.metadata).length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(log.metadata).map(([k, v]) => (
                        <span
                          key={k}
                          className="rounded-[2px] border border-line bg-parchment/60 px-1.5 py-0.5 font-sans text-[10px] text-ink-muted tabular-nums"
                        >
                          {k}: {Array.isArray(v) ? v.join(', ') : String(v)}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted tabular-nums">
                    {log.targetId ? (
                      <span className="max-w-[200px] truncate">{log.targetId}</span>
                    ) : (
                      <span />
                    )}
                    <span>IP: {log.ipAddress || '-'}</span>
                  </div>
                </article>
              ))}
            </div>

            {/* Tabel Desktop (>= lg) */}
            <div className="hidden overflow-x-auto border-y border-line bg-surface lg:block">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-parchment/70 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                    <th className="px-4 py-3">Waktu (WIB)</th>
                    <th className="px-4 py-3">Aktor</th>
                    <th className="px-4 py-3">Aksi</th>
                    <th className="px-4 py-3">Ringkasan</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((log) => (
                    <tr
                      key={log.uuid}
                      className="align-top transition-colors hover:bg-parchment/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-sans text-ink-muted tabular-nums">
                        {formatWibDateTime(log.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{log.actorName || log.actorEmail}</p>
                        <p className="text-[11px] text-ink-muted">{log.actorEmail}</p>
                        <span
                          className={`mt-1 inline-block rounded-[2px] border px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.05em] ${
                            log.actorRole === USER_ROLE.SUPERADMIN
                              ? 'border-ink bg-ink text-bone'
                              : 'border-line bg-parchment text-ink-muted'
                          }`}
                        >
                          {log.actorRole}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-block rounded-[2px] border border-line bg-parchment px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.04em] text-ink">
                          {log.action}
                        </span>
                      </td>
                      <td className="max-w-md px-4 py-3 leading-relaxed text-ink">
                        <p>{log.summary}</p>
                        {Object.keys(log.metadata).length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {Object.entries(log.metadata).map(([k, v]) => (
                              <span
                                key={k}
                                className="rounded-[2px] border border-line bg-parchment/60 px-1.5 py-0.5 font-sans text-[10px] text-ink-muted tabular-nums"
                              >
                                {k}: {Array.isArray(v) ? v.join(', ') : String(v)}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-sans text-[11px] text-ink-muted tabular-nums">
                        <span className="font-medium text-ink">{log.targetType}</span>
                        {log.targetId ? (
                          <span className="mt-0.5 block max-w-[160px] truncate">
                            {log.targetId}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-sans text-[11px] text-ink-muted tabular-nums">
                        {log.ipAddress || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted">
              <p className="tabular-nums">
                Menampilkan halaman {meta.page} dari {meta.totalPages} ({meta.total} aktivitas)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          </div>
        )}
      </ScrollReveal>
    </div>
  );
}
