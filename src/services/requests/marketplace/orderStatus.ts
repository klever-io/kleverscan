import { IMarketplaceOrder } from '@/types/marketplaces';

export type MarketplaceOrderState = 'open' | 'expired' | 'sold' | 'canceled';

export const orderState = (
  order: Pick<IMarketplaceOrder, 'status' | 'endTime'>,
  nowSeconds: number,
): MarketplaceOrderState => {
  if (order.status === 'fulfilled') return 'sold';
  if (order.status === 'canceled') return 'canceled';
  // Only `created` with a future endTime is open: an unknown status or a
  // missing endTime must never offer the buy action.
  const stillRunning =
    order.status === 'created' &&
    Number.isFinite(order.endTime) &&
    order.endTime > nowSeconds;
  return stillRunning ? 'open' : 'expired';
};
