import { PRODUCTION_STATUS, type ProductionStatus } from '@yng/shared';

export const ORDER_POLL_INTERVAL_MS = 10_000;

export function isFinalOrderStatus(status: ProductionStatus | null | undefined): boolean {
  return status === PRODUCTION_STATUS.COMPLETED || status === PRODUCTION_STATUS.CANCELLED;
}
