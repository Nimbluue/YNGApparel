import {
  autoCompleteShippedOrders,
  type AdvisoryLockPool,
  type AutoCompleteOrdersSummary,
} from '../services/schedulerService.js';

export type { AdvisoryLockPool, AutoCompleteOrdersSummary };

/**
 * Menjalankan job terjadwal auto-complete untuk pesanan berstatus `SHIPPING`
 * yang sudah melewati batas hari penyelesaian (default 7 hari) dan lunas.
 */
export async function runAutoCompleteShippedOrders(
  days = 7,
  pool?: AdvisoryLockPool
): Promise<AutoCompleteOrdersSummary> {
  return autoCompleteShippedOrders({
    autoCompleteDays: days,
    pool,
  });
}

export default runAutoCompleteShippedOrders;
