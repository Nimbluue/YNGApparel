import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { OrderHistoryList } from '../../components/order/OrderHistoryList';
import { EditorialBackBar } from '../../components/ui/EditorialBackBar';
import { ErrorState } from '../../components/ui/ErrorState';
import { CardSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { useLanguage } from '../../context/LanguageContext';
import { listMyOrders, orderQueryKeys } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';
import { ORDER_POLL_INTERVAL_MS, isFinalOrderStatus } from '../../utils/smartPolling';

const ORDERS_PER_PAGE = 20;

export default function MyOrders() {
  const { t, pick } = useLanguage();
  const [page, setPage] = useState(1);

  const ordersQuery = useQuery({
    queryKey: orderQueryKeys.list(page, ORDERS_PER_PAGE),
    queryFn: () => listMyOrders(page, ORDERS_PER_PAGE),
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      const list = query.state.data?.items;
      if (!list) return ORDER_POLL_INTERVAL_MS;
      return list.some((item) => !isFinalOrderStatus(item.productionStatus))
        ? ORDER_POLL_INTERVAL_MS
        : false;
    },
  });

  if (ordersQuery.isLoading) {
    return (
      <div className="w-full space-y-6">
        <div className="space-y-2 border-b border-line pb-5">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-9 w-60" />
        </div>
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (ordersQuery.error) {
    const parsed = extractApiError(
      ordersQuery.error,
      pick('Gagal memuat daftar pesanan Anda.', 'Failed to load your orders.')
    );
    return (
      <div className="mx-auto max-w-2xl py-6">
        <ErrorState
          eyebrow={t('common.errorEyebrow')}
          retryLabel={t('common.retry')}
          title={pick('Daftar pesanan belum dapat dimuat', 'Orders list could not be loaded')}
          message={parsed.message}
          retry={() => void ordersQuery.refetch()}
        />
      </div>
    );
  }

  const orders = ordersQuery.data?.items ?? [];
  const meta = ordersQuery.data?.meta ?? {
    page: 1,
    limit: ORDERS_PER_PAGE,
    total: 0,
    totalPages: 1,
  };

  return (
    <div className="w-full space-y-6 pb-8">
      <EditorialBackBar
        fallbackTo="/akun"
        breadcrumbs={[
          { label: t('breadcrumb.home'), to: '/' },
          { label: t('breadcrumb.account'), to: '/akun' },
          { label: t('breadcrumb.orders') },
        ]}
      />

      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div className="min-w-0">
          <p className="eyebrow">YNG Studio · {pick('Pesanan Saya', 'My Orders')}</p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-ink sm:text-3xl">
            {pick('Riwayat & Status Pesanan', 'Order History & Status')}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {pick(
              'Pantau tagihan pembayaran, verifikasi desain, progres sablon, hingga nomor resi kurir.',
              'Monitor payment invoices, design review, print progress, and courier tracking.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/keranjang" className="btn-secondary">
            {pick('Keranjang', 'Cart')}
          </Link>
          <Link to="/custom-lab" className="btn-primary">
            {pick('+ Buat Custom Baru', '+ New Custom Design')}
          </Link>
        </div>
      </header>

      <OrderHistoryList
        orders={orders}
        layoutIdSuffix="my-orders"
        emptyAction={
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/custom-lab" className="btn-primary">
              {pick('Mulai di Custom Lab', 'Start in Custom Lab')}
            </Link>
            <Link to="/keranjang" className="btn-secondary">
              {pick('Cek Keranjang', 'View Cart')}
            </Link>
          </div>
        }
      />

      {meta.totalPages > 1 ? (
        <nav
          aria-label={pick('Navigasi halaman pesanan', 'Orders pagination')}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
        >
          <p className="tabular-price text-xs text-muted">
            {pick(
              `Halaman ${meta.page} dari ${meta.totalPages} (${meta.total} pesanan)`,
              `Page ${meta.page} of ${meta.totalPages} (${meta.total} orders)`
            )}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-secondary px-4 py-2 text-xs"
            >
              {pick('Sebelumnya', 'Previous')}
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              className="btn-secondary px-4 py-2 text-xs"
            >
              {pick('Berikutnya', 'Next')}
            </button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
