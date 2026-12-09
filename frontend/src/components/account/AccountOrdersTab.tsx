import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { listMyOrders, orderQueryKeys } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';
import { ORDER_POLL_INTERVAL_MS, isFinalOrderStatus } from '../../utils/smartPolling';
import { OrderHistoryList } from '../order/OrderHistoryList';
import { ErrorState } from '../ui/ErrorState';
import { CardSkeleton } from '../ui/Skeleton';

/**
 * Tab Pesanan di halaman `/akun` — memakai komponen OrderHistoryList Visual-First
 * yang seragam dengan `/pesanan`.
 */
export function AccountOrdersTab() {
  const { t, pick } = useLanguage();

  const ordersQuery = useQuery({
    queryKey: orderQueryKeys.list(1, 20),
    queryFn: () => listMyOrders(1, 20),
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
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (ordersQuery.error) {
    const parsed = extractApiError(
      ordersQuery.error,
      pick('Gagal memuat daftar pesanan.', 'Failed to load orders.')
    );
    return (
      <ErrorState
        eyebrow={t('common.errorEyebrow')}
        retryLabel={t('common.retry')}
        title={pick('Daftar pesanan belum dapat dimuat', 'Unable to load orders')}
        message={parsed.message}
        retry={() => void ordersQuery.refetch()}
      />
    );
  }

  const orders = ordersQuery.data?.items ?? [];
  const total = ordersQuery.data?.meta.total ?? orders.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            {t('account.ordersTitle')}{' '}
            <span className="tabular-price font-mono text-sm font-normal text-muted">
              ({total})
            </span>
          </h2>
          <p className="mt-1 text-xs text-muted">{t('account.ordersSubtitle')}</p>
        </div>

        <Link
          to="/pesanan"
          className="inline-flex min-h-touch items-center gap-1.5 rounded-sm border border-line bg-surface px-4 text-xs font-semibold uppercase tracking-[0.08em] text-ink transition-colors hover:border-ink hover:bg-parchment"
        >
          <span>{t('account.viewAllOrders')}</span>
          <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
        </Link>
      </div>

      <OrderHistoryList
        orders={orders}
        layoutIdSuffix="account-orders"
        emptyAction={
          <Link to="/custom-lab" className="btn-primary rounded-sm">
            {t('account.startCustomLab')}
          </Link>
        }
      />
    </div>
  );
}
