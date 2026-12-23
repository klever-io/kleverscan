import { IMarketplaceOrder } from '@/types/marketplaces';

export type MarketplaceOrderState =
  | 'open'
  | 'expired'
  | 'ended'
  | 'sold'
  | 'canceled';

export const orderState = (
  order: Pick<
    IMarketplaceOrder,
    'status' | 'endTime' | 'marketType' | 'currentBid'
  >,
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
  if (stillRunning) return 'open';
  const hasBid = Number.isFinite(order.currentBid) && order.currentBid > 0;
  const wonByBid =
    order.status === 'created' && order.marketType === 'Auction' && hasBid;
  return wonByBid ? 'ended' : 'expired';
};
